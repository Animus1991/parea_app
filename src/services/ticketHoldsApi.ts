/**
 * Seat holds the venue confirms through a link (Φ29). Fails soft (null) on
 * static hosting; the app then keeps the demo hold, and says so.
 */
import { identityHeaders, jsonInit, softCall } from './softApi';

export interface HoldCardDto {
  eventTitle: string;
  date: string;
  time: string;
  area: string;
  seats: number;
  unitPrice: number;
  hostFirstName: string;
}

export type HoldStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled';

export interface HoldViewDto {
  id: string;
  card: HoldCardDto;
  status: HoldStatus;
  note: string;
  decidedAt: string | null;
}

const asView = (body: unknown): HoldViewDto | null => {
  const b = body as Partial<HoldViewDto> | null;
  return b && typeof b.id === 'string' && b.card && typeof b.status === 'string' ? (b as HoldViewDto) : null;
};

export async function createVenueHold(
  card: HoldCardDto,
  hostKey: string,
  group: { groupId: string; members: string[]; me: string },
): Promise<{ id: string; venueKey: string } | null> {
  const res = await softCall('/api/ticket-holds', {
    method: 'POST',
    ...jsonInit({ card, hostKey, groupId: group.groupId, members: group.members }, await identityHeaders(group.me)),
  });
  const b = res?.body as { id?: unknown; venueKey?: unknown } | null | undefined;
  return res?.status === 201 && typeof b?.id === 'string' && typeof b.venueKey === 'string' ? { id: b.id, venueKey: b.venueKey } : null;
}

export interface MemberHoldViewDto {
  id: string;
  groupId: string;
  status: HoldStatus;
  note: string;
  decidedAt: string | null;
  payments: Record<string, 'pending' | 'paid'>;
  unitPrice: number;
  seats: number;
}

const asMemberView = (body: unknown): MemberHoldViewDto | null => {
  const b = body as Partial<MemberHoldViewDto> & { hostKey?: unknown; venueKey?: unknown } | null;
  if (!b || typeof b.id !== 'string' || typeof b.groupId !== 'string' || typeof b.status !== 'string') return null;
  if (b.hostKey || b.venueKey) return null;
  if (!b.payments || typeof b.payments !== 'object') return null;
  return b as MemberHoldViewDto;
};

export async function readHoldAsMember(groupId: string, me: string): Promise<MemberHoldViewDto | null> {
  const res = await softCall(`/api/ticket-holds/group/${encodeURIComponent(groupId)}`, { headers: await identityHeaders(me) });
  return res?.status === 200 ? asMemberView(res.body) : null;
}

export async function payHoldShare(groupId: string, me: string): Promise<MemberHoldViewDto | 'unavailable' | 'error'> {
  const res = await softCall(`/api/ticket-holds/group/${encodeURIComponent(groupId)}/pay`, {
    method: 'POST',
    ...jsonInit({}, await identityHeaders(me)),
  });
  if (!res) return 'unavailable';
  return (res.status === 200 && asMemberView(res.body)) || 'error';
}

export async function readHoldAsHost(id: string, hostKey: string): Promise<HoldViewDto | null> {
  const res = await softCall(`/api/ticket-holds/${encodeURIComponent(id)}`, { headers: { 'X-Host-Key': hostKey } });
  return res?.status === 200 ? asView(res.body) : null;
}

export type VenueRead = HoldViewDto | 'forbidden' | 'not_found' | 'unavailable';

export async function readHoldAsVenue(id: string, venueKey: string): Promise<VenueRead> {
  const res = await softCall(`/api/ticket-holds/${encodeURIComponent(id)}`, { headers: { 'X-Venue-Key': venueKey } });
  if (!res) return 'unavailable';
  if (res.status === 403) return 'forbidden';
  if (res.status === 404) return 'not_found';
  return asView(res.body) ?? 'unavailable';
}

export async function decideAsVenue(
  id: string,
  venueKey: string,
  decision: 'confirmed' | 'declined',
  note: string,
): Promise<HoldViewDto | 'already_decided' | 'error'> {
  const res = await softCall(`/api/ticket-holds/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    ...jsonInit({ decision, note }, { 'X-Venue-Key': venueKey }),
  });
  if (res?.status === 409) return 'already_decided';
  return (res?.status === 200 && asView(res.body)) || 'error';
}

export async function cancelVenueHold(id: string, hostKey: string): Promise<boolean | null> {
  const res = await softCall(`/api/ticket-holds/${encodeURIComponent(id)}/cancel`, { method: 'POST', headers: { 'X-Host-Key': hostKey } });
  if (!res) return null;
  return res.status === 200;
}

export async function cancelGroupHold(groupId: string, me: string): Promise<'ok' | 'unavailable' | 'error'> {
  const res = await softCall(`/api/ticket-holds/group/${encodeURIComponent(groupId)}/cancel`, {
    method: 'POST',
    ...jsonInit({}, await identityHeaders(me)),
  });
  if (!res) return 'unavailable';
  return res.status === 200 ? 'ok' : 'error';
}
