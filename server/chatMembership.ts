/**
 * Who may join a chat room or a group call. Demo mode uses the seed groups
 * and conversations. Firebase reads chatRooms/{id}.memberIds with the
 * caller's ID token (the same document members can already read). Unknown
 * rooms stay closed.
 */
import { mockConversations } from '../src/data/mockChatData.ts';
import { mockGroups } from '../src/data/mockGroups.ts';
import { mockOutingGroups } from '../src/data/mockOutings.ts';

const roster = new Map<string, Set<string>>();

function remember(conversationId: string, userIds: readonly string[]) {
  const set = roster.get(conversationId) ?? new Set<string>();
  for (const id of userIds) set.add(id);
  roster.set(conversationId, set);
}

function seed() {
  for (const group of [...mockGroups, ...mockOutingGroups]) {
    remember(group.id, group.members);
    remember(`conv_${group.id}`, group.members);
  }
  for (const conversation of mockConversations) {
    remember(conversation.id, conversation.participantUserIds);
    if (conversation.groupId) {
      remember(conversation.groupId, conversation.participantUserIds);
      remember(`conv_${conversation.groupId}`, conversation.participantUserIds);
    }
  }
}
seed();

/** Test/trusted server paths only — never from an unverified client body. */
export function rememberChatMembers(conversationId: string, userIds: readonly string[]): void {
  remember(conversationId, userIds);
}

export function aliases(conversationId: string): string[] {
  const ids = [conversationId];
  if (conversationId.startsWith('conv_')) ids.push(conversationId.slice(5));
  else ids.push(`conv_${conversationId}`);
  return ids;
}

export function isChatMember(conversationId: string, userId: string): boolean {
  return aliases(conversationId).some((id) => roster.get(id)?.has(userId));
}

export function chatMembersOf(conversationId: string): string[] {
  const ids = new Set<string>();
  for (const alias of aliases(conversationId)) {
    for (const id of roster.get(alias) ?? []) ids.add(id);
  }
  return [...ids];
}

type FirestoreMemberIds = {
  fields?: { memberIds?: { arrayValue?: { values?: { stringValue?: string }[] } } };
};

async function firestoreHasMember(projectId: string, conversationId: string, userId: string, token: string): Promise<boolean> {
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
      if (ids.includes(userId)) return true;
    } catch {
      /* fail closed for this document */
    }
  }
  return false;
}

export async function isChatMemberAsync(
  conversationId: string,
  userId: string,
  opts?: { token?: string | null; projectId?: string },
): Promise<boolean> {
  if (isChatMember(conversationId, userId)) return true;
  if (opts?.token && opts.projectId) return firestoreHasMember(opts.projectId, conversationId, userId, opts.token);
  return false;
}
