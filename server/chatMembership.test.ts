// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  addRoomMember,
  chatMembersOf,
  ensureDirect,
  ensureGroup,
  identitiesFor,
  isChatMember,
  isChatMemberAny,
  isRoomHost,
  rememberChatMembers,
  removeRoomMember,
} from './chatMembership';

describe('chat membership for calls and rooms', () => {
  it('lets seeded group members in, and nobody else', () => {
    expect(isChatMember('g-nn1', 'u1')).toBe(true);
    expect(isChatMember('conv_g-nn1', 'u2')).toBe(true);
    expect(isChatMember('g2', 'u1')).toBe(true);
    expect(isChatMember('conv_g2', 'u3')).toBe(true);
    expect(isChatMember('g-nn1', 'stranger')).toBe(false);
    expect(isChatMember('unknown_room', 'u1')).toBe(false);
  });

  it('lets a trusted server path replace members for a live group', () => {
    rememberChatMembers('g_live2', ['host', 'ana']);
    expect(isChatMember('g_live2', 'ana')).toBe(true);
    expect(isChatMember('conv_g_live2', 'host')).toBe(true);
    expect(isChatMember('unknown_room', 'host')).toBe(false);
  });

  it('opens a new group for its host and admits people who join later', () => {
    expect(ensureGroup('g_new_room', 'hostA')).toBe('created');
    expect(isChatMember('g_new_room', 'hostA')).toBe(true);
    expect(isChatMemberAny('conv_g_new_room', ['hostA'])).toBe(true);
    expect(isChatMember('conv_g_new_room', 'friend')).toBe(false);
    expect(addRoomMember('g_new_room', 'friend', ['friend'])).toBe('ok');
    expect(isChatMember('g_new_room', 'friend')).toBe(true);
    expect(isChatMemberAny('conv_g_new_room', ['friend'])).toBe(true);
    expect(addRoomMember('g_new_room', 'stranger', ['other'])).toBe('forbidden');
    expect(removeRoomMember('g_new_room', 'friend', ['friend'])).toBe('ok');
    expect(isChatMember('g_new_room', 'friend')).toBe(false);
    expect(isRoomHost('g_new_room', ['hostA'])).toBe(true);
  });

  it('opens a direct chat for the two people in it, not a third', () => {
    expect(ensureDirect('conv_dm_host_peer', ['host'], 'peer')).toBe('ok');
    expect(isChatMember('conv_dm_host_peer', 'host')).toBe(true);
    expect(isChatMember('conv_dm_host_peer', 'peer')).toBe(true);
    expect(isChatMemberAny('conv_dm_host_peer', ['peer'])).toBe(true);
    expect(ensureDirect('conv_dm_host_peer', ['stranger'], 'peer')).toBe('forbidden');
  });

  it('lets the host add a member who then passes admission under the conv_ alias', () => {
    expect(ensureGroup('g_host_add', 'hostA')).toBe('created');
    expect(addRoomMember('g_host_add', 'guest', ['hostA'])).toBe('ok');
    expect(isChatMemberAny('conv_g_host_add', ['guest'])).toBe(true);
    expect(isChatMemberAny('conv_g_host_add', ['stranger'])).toBe(false);
  });

  it('treats a Firebase uid linked by email as the seed member', () => {
    expect(identitiesFor({ uid: 'firebase-alex', email: 'alex@nakamas.demo' })).toEqual(['firebase-alex', 'u1']);
    expect(isChatMemberAny('g-nn1', identitiesFor({ uid: 'firebase-alex', email: 'alex@nakamas.demo' }))).toBe(true);
    expect(isChatMemberAny('g-nn1', identitiesFor({ uid: 'firebase-stranger', email: 'nobody@example.com' }))).toBe(false);
  });

  it('drops a departed member from the live roster used for holds', () => {
    rememberChatMembers('g_depart', ['u1', 'u2', 'u3']);
    expect(removeRoomMember('g_depart', 'u3', ['u3'])).toBe('ok');
    expect(chatMembersOf('g_depart').sort()).toEqual(['u1', 'u2']);
    expect(isRoomHost('g_depart', ['u1'])).toBe(true);
  });
});
