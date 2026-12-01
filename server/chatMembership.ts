/**
 * Who may join a chat room or a group call, and who may create a venue hold.
 * Seeded groups start here; create/join/leave (authenticated) replace that
 * roster. Firebase can still confirm chatRooms/{id}.memberIds with the
 * caller's ID token. Unknown rooms stay closed until someone creates them.
 */
import { mockConversations } from '../src/data/mockChatData.ts';
import { mockGroups } from '../src/data/mockGroups.ts';
import { mockOutingGroups } from '../src/data/mockOutings.ts';
import { resolveMockUserIdByEmail } from '../src/data/mockUserEmails.ts';

const ROOM_ID = /^[A-Za-z0-9:_-]{1,128}$/;
const USER_ID = /^[A-Za-z0-9_-]{1,64}$/;

export interface ChatRoom {
  id: string;
  kind: 'group' | 'direct';
  hostId: string | null;
  members: Set<string>;
}

const rooms = new Map<string, ChatRoom>();

export function aliases(conversationId: string): string[] {
  const ids = [conversationId];
  if (conversationId.startsWith('conv_')) ids.push(conversationId.slice(5));
  else ids.push(`conv_${conversationId}`);
  return ids;
}

function index(room: ChatRoom) {
  for (const id of aliases(room.id)) rooms.set(id, room);
}

export function getRoom(conversationId: string): ChatRoom | undefined {
  for (const id of aliases(conversationId)) {
    const room = rooms.get(id);
    if (room) return room;
  }
  return undefined;
}

function putRoom(room: ChatRoom): ChatRoom {
  index(room);
  return room;
}

function seed() {
  for (const group of [...mockGroups, ...mockOutingGroups]) {
    putRoom({ id: group.id, kind: 'group', hostId: group.hostId ?? group.members[0] ?? null, members: new Set(group.members) });
  }
  for (const conversation of mockConversations) {
    if (getRoom(conversation.id)) {
      for (const id of conversation.participantUserIds) getRoom(conversation.id)!.members.add(id);
      continue;
    }
    putRoom({
      id: conversation.id,
      kind: conversation.type === 'direct' ? 'direct' : 'group',
      hostId: conversation.groupId ? (getRoom(conversation.groupId)?.hostId ?? conversation.participantUserIds[0] ?? null) : null,
      members: new Set(conversation.participantUserIds),
    });
  }
}
seed();

/** Canonical ids for one signed-in person: Firebase uid plus a linked seed id from the verified email. */
export function identitiesFor(actor: { uid: string; email?: string | null } | string): string[] {
  if (typeof actor === 'string') return USER_ID.test(actor) ? [actor] : [];
  const ids = [actor.uid];
  const linked = resolveMockUserIdByEmail(actor.email);
  if (linked && linked !== actor.uid) ids.push(linked);
  return ids.filter((id) => USER_ID.test(id) || ROOM_ID.test(id)).filter((id, i, all) => all.indexOf(id) === i);
}

export function isChatMember(conversationId: string, userId: string): boolean {
  return Boolean(getRoom(conversationId)?.members.has(userId));
}

export function isChatMemberAny(conversationId: string, identities: readonly string[]): boolean {
  const room = getRoom(conversationId);
  return Boolean(room && identities.some((id) => room.members.has(id)));
}

export function isRoomHost(conversationId: string, identities: readonly string[]): boolean {
  const room = getRoom(conversationId);
  return Boolean(room?.hostId && identities.includes(room.hostId));
}

export function chatMembersOf(conversationId: string): string[] {
  return [...(getRoom(conversationId)?.members ?? [])];
}

/** Test/trusted server paths — replaces the roster (does not union). */
export function rememberChatMembers(conversationId: string, userIds: readonly string[]): void {
  putRoom({
    id: conversationId,
    kind: conversationId.includes('dm') ? 'direct' : 'group',
    hostId: conversationId.includes('dm') ? null : (userIds[0] ?? null),
    members: new Set(userIds),
  });
}

export function ensureGroup(id: string, hostId: string): 'created' | 'exists' | 'invalid' {
  if (!ROOM_ID.test(id) || !USER_ID.test(hostId)) return 'invalid';
  const existing = getRoom(id);
  if (existing) return 'exists';
  putRoom({ id, kind: 'group', hostId, members: new Set([hostId]) });
  return 'created';
}

export function addRoomMember(
  id: string,
  userId: string,
  by: readonly string[],
): 'ok' | 'not_found' | 'forbidden' | 'invalid' {
  if (!USER_ID.test(userId)) return 'invalid';
  const room = getRoom(id);
  if (!room) return 'not_found';
  const host = Boolean(room.hostId && by.includes(room.hostId));
  const self = by.includes(userId);
  if (room.kind === 'direct') return 'forbidden';
  if (!host && !self) return 'forbidden';
  room.members.add(userId);
  return 'ok';
}

export function removeRoomMember(
  id: string,
  userId: string,
  by: readonly string[],
): 'ok' | 'not_found' | 'forbidden' {
  const room = getRoom(id);
  if (!room) return 'not_found';
  const host = Boolean(room.hostId && by.includes(room.hostId));
  const self = by.includes(userId);
  if (!host && !self) return 'forbidden';
  room.members.delete(userId);
  if (room.hostId === userId) room.hostId = [...room.members][0] ?? null;
  return 'ok';
}

export function ensureDirect(id: string, actorIds: readonly string[], peerId: string): 'ok' | 'forbidden' | 'invalid' {
  if (!ROOM_ID.test(id) || !USER_ID.test(peerId) || actorIds.length < 1) return 'invalid';
  if (actorIds.includes(peerId)) return 'invalid';
  const existing = getRoom(id);
  if (existing) {
    if (!actorIds.some((a) => existing.members.has(a))) return 'forbidden';
    return 'ok';
  }
  putRoom({ id, kind: 'direct', hostId: null, members: new Set([actorIds[0], peerId]) });
  return 'ok';
}

type FirestoreMemberIds = {
  fields?: { memberIds?: { arrayValue?: { values?: { stringValue?: string }[] } } };
};

async function firestoreHasMember(projectId: string, conversationId: string, userIds: readonly string[], token: string): Promise<boolean> {
  const docs = aliases(conversationId).flatMap((id) => [
    `chatRooms/${encodeURIComponent(id)}`,
    `groups/${encodeURIComponent(id)}`,
  ]);
  for (const path of docs) {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}`;
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(1500) });
      if (!res.ok) continue;
      const body = (await res.json()) as FirestoreMemberIds;
      const ids = body.fields?.memberIds?.arrayValue?.values?.map((v) => v.stringValue).filter((id): id is string => Boolean(id)) ?? [];
      if (userIds.some((id) => ids.includes(id))) return true;
    } catch {
      /* fail closed for this document */
    }
  }
  return false;
}

export async function isChatMemberAsync(
  conversationId: string,
  userId: string,
  opts?: { token?: string | null; projectId?: string; identities?: readonly string[] },
): Promise<boolean> {
  const identities = opts?.identities?.length ? opts.identities : [userId];
  if (isChatMemberAny(conversationId, identities)) return true;
  if (opts?.token && opts.projectId) return firestoreHasMember(opts.projectId, conversationId, identities, opts.token);
  return false;
}
