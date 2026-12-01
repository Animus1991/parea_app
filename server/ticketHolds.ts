/**
 * Seat holds confirmed by the venue (Φ29) — the real «partner» that needs no
 * signed partnership: the host sends the venue a link; the box office opens
 * it (no account), sees the request and confirms or declines, optionally with
 * a note for the group (e.g. «on Alex's name, code 4821»).
 *
 * Two secrets, both stored as SHA-256 only:
 * - the host key (made on the host's phone) reads the status and cancels;
 * - the venue key (made here) is in the venue link's #fragment and decides.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { runtimeDir } from './runtimeDir.ts';
import { stripControl } from '../src/lib/inviteCard.ts';

export const HOLD_ID_PATTERN = /^hold_[a-f0-9]{24}$/;
const KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export interface HoldCard {
  eventTitle: string;
  date: string;
  time: string;
  area: string;
  seats: number;
  unitPrice: number;
  hostFirstName: string;
}

export type HoldStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled';

export interface HoldView {
  id: string;
  card: HoldCard;
  status: HoldStatus;
  note: string;
  decidedAt: string | null;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? stripControl(v).trim().slice(0, max) : '');

export function sanitizeHoldCard(raw: unknown): HoldCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const seats = Number(r.seats);
  const unitPrice = Number(r.unitPrice);
  const card: HoldCard = {
    eventTitle: str(r.eventTitle, 140),
    date: str(r.date, 10),
    time: str(r.time, 5),
    area: str(r.area, 80),
    seats: Number.isInteger(seats) ? seats : -1,
    unitPrice: Number.isFinite(unitPrice) ? Math.round(unitPrice * 100) / 100 : -1,
    hostFirstName: str(r.hostFirstName, 40),
  };
  if (!card.eventTitle || !/^\d{4}-\d{2}-\d{2}$/.test(card.date) || !/^\d{1,2}:\d{2}$/.test(card.time)) return null;
  if (card.seats < 1 || card.seats > 50 || card.unitPrice < 0 || card.unitPrice > 10_000) return null;
  return card;
}

export const validKey = (k: unknown): k is string => typeof k === 'string' && KEY_PATTERN.test(k);
const hash = (k: string) => createHash('sha256').update(k).digest('hex');
function matches(stored: string, key: string) {
  const a = Buffer.from(stored);
  const b = Buffer.from(hash(key));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function openTicketHoldsDb(file = path.join(runtimeDir(), 'ticket-holds.db')): DatabaseSync {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS ticket_holds (
      id TEXT PRIMARY KEY NOT NULL,
      card TEXT NOT NULL,
      host_key_hash TEXT NOT NULL,
      venue_key_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      note TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      created_at TEXT NOT NULL
    );
  `);
  return db;
}

type Row = { id: string; card: string; host_key_hash: string; venue_key_hash: string; status: HoldStatus; note: string; decided_at: string | null };

const view = (r: Row): HoldView => ({ id: r.id, card: JSON.parse(r.card) as HoldCard, status: r.status, note: r.note, decidedAt: r.decided_at });
const row = (db: DatabaseSync, id: string) => db.prepare('SELECT * FROM ticket_holds WHERE id = ?').get(id) as Row | undefined;

export function createHold(db: DatabaseSync, card: HoldCard, hostKey: string, now = new Date()): { id: string; venueKey: string } {
  const id = `hold_${randomBytes(12).toString('hex')}`;
  const venueKey = randomBytes(24).toString('base64url');
  db.prepare('INSERT INTO ticket_holds (id, card, host_key_hash, venue_key_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    JSON.stringify(card),
    hash(hostKey),
    hash(venueKey),
    now.toISOString(),
  );
  return { id, venueKey };
}

/** The request as the venue sees it, or as the host sees it — each with their own key. */
export function readHold(db: DatabaseSync, id: string, key: { venue?: string; host?: string }): HoldView | 'not_found' | 'forbidden' {
  const r = row(db, id);
  if (!r) return 'not_found';
  const ok = (key.venue && matches(r.venue_key_hash, key.venue)) || (key.host && matches(r.host_key_hash, key.host));
  return ok ? view(r) : 'forbidden';
}

export function decideHold(
  db: DatabaseSync,
  id: string,
  venueKey: string,
  decision: 'confirmed' | 'declined',
  note: unknown,
  now = new Date(),
): HoldView | 'not_found' | 'forbidden' | 'already_decided' {
  const r = row(db, id);
  if (!r) return 'not_found';
  if (!matches(r.venue_key_hash, venueKey)) return 'forbidden';
  if (r.status !== 'pending') return 'already_decided';
  db.prepare('UPDATE ticket_holds SET status = ?, note = ?, decided_at = ? WHERE id = ?').run(decision, str(note, 200), now.toISOString(), id);
  return view(row(db, id)!);
}

export function cancelHold(db: DatabaseSync, id: string, hostKey: string): 'ok' | 'not_found' | 'forbidden' {
  const r = row(db, id);
  if (!r) return 'not_found';
  if (!matches(r.host_key_hash, hostKey)) return 'forbidden';
  db.prepare("UPDATE ticket_holds SET status = 'cancelled' WHERE id = ?").run(id);
  return 'ok';
}
