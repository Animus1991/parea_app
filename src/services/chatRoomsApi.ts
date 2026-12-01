/**
 * Trusted chat-room membership on the app's server (calls + venue holds).
 * Fails soft on static hosting: those builds have no Socket.IO either.
 */
import { identityHeaders, jsonInit, softCall } from './softApi';

export async function ensureGroupRoom(groupId: string, me: string): Promise<boolean> {
  const res = await softCall(`/api/chat-rooms/${encodeURIComponent(groupId)}`, {
    method: 'PUT',
    ...jsonInit({ kind: 'group' }, await identityHeaders(me)),
  });
  return Boolean(res && (res.status === 200 || res.status === 201));
}

export async function addGroupRoomMember(groupId: string, userId: string, me: string): Promise<boolean> {
  const res = await softCall(`/api/chat-rooms/${encodeURIComponent(groupId)}/members`, {
    method: 'POST',
    ...jsonInit({ userId }, await identityHeaders(me)),
  });
  return res?.status === 200;
}

export async function removeGroupRoomMember(groupId: string, userId: string, me: string): Promise<boolean> {
  const res = await softCall(`/api/chat-rooms/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: await identityHeaders(me),
  });
  return res?.status === 200;
}

export async function ensureDirectRoom(conversationId: string, peerId: string, me: string): Promise<boolean> {
  const res = await softCall(`/api/chat-rooms/${encodeURIComponent(conversationId)}`, {
    method: 'PUT',
    ...jsonInit({ kind: 'direct', peerId }, await identityHeaders(me)),
  });
  return Boolean(res && (res.status === 200 || res.status === 201));
}

/** Host creates the room if needed, then adds themself and anyone they may add. */
export async function syncGroupAdmission(groupId: string, me: string, memberIds: readonly string[] = []): Promise<void> {
  await ensureGroupRoom(groupId, me);
  await addGroupRoomMember(groupId, me, me);
  for (const id of memberIds) {
    if (id !== me) await addGroupRoomMember(groupId, id, me);
  }
}
