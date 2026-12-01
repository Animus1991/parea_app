// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cancelHold, createHold, decideHold, openTicketHoldsDb, readHold, sanitizeHoldCard } from './ticketHolds';

const card = { eventTitle: 'Τζαζ στο Γκάζι', date: '2026-12-12', time: '21:30', area: 'Γκάζι', seats: 5, unitPrice: 12.5, hostFirstName: 'Αλέξης' };
const HOST = 'h'.repeat(32);

describe('seat holds confirmed by the venue (Φ29)', () => {
  it('cleans the card and rejects nonsense', () => {
    expect(sanitizeHoldCard({ ...card, extra: 1 })).toEqual(card);
    expect(sanitizeHoldCard({ ...card, seats: 0 })).toBeNull();
    expect(sanitizeHoldCard({ ...card, date: 'soon' })).toBeNull();
    expect(sanitizeHoldCard({ ...card, unitPrice: -1 })).toBeNull();
  });

  it('the venue decides once with its key; the host reads with theirs; nobody else reads', () => {
    const db = openTicketHoldsDb(':memory:');
    const { id, venueKey } = createHold(db, card, HOST);
    expect(id).toMatch(/^hold_[a-f0-9]{24}$/);
    expect(readHold(db, id, { venue: venueKey })).toMatchObject({ status: 'pending', card });
    expect(readHold(db, id, { host: HOST })).toMatchObject({ status: 'pending' });
    expect(readHold(db, id, { venue: 'x'.repeat(32) })).toBe('forbidden');
    expect(readHold(db, id, {})).toBe('forbidden');
    expect(decideHold(db, id, HOST, 'confirmed', '')).toBe('forbidden'); // the host cannot confirm for the venue
    const done = decideHold(db, id, venueKey, 'confirmed', 'Στο όνομα Αλέξης · κωδικός 4821\u0007');
    expect(done).toMatchObject({ status: 'confirmed', note: 'Στο όνομα Αλέξης · κωδικός 4821' });
    expect(decideHold(db, id, venueKey, 'declined', '')).toBe('already_decided');
    expect(readHold(db, id, { host: HOST })).toMatchObject({ status: 'confirmed' });
  });

  it('the host can cancel; then the venue can no longer confirm', () => {
    const db = openTicketHoldsDb(':memory:');
    const { id, venueKey } = createHold(db, card, HOST);
    expect(cancelHold(db, id, 'y'.repeat(32))).toBe('forbidden');
    expect(cancelHold(db, id, HOST)).toBe('ok');
    expect(decideHold(db, id, venueKey, 'confirmed', '')).toBe('already_decided');
    expect(readHold(db, 'hold_nope', { host: HOST })).toBe('not_found');
  });
});
