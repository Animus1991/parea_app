// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isChatMember, rememberChatMembers } from './chatMembership';

describe('chat membership for calls and rooms', () => {
  it('lets seeded group members in, and nobody else', () => {
    expect(isChatMember('g-nn1', 'u1')).toBe(true);
    expect(isChatMember('conv_g-nn1', 'u2')).toBe(true);
    expect(isChatMember('g2', 'u1')).toBe(true);
    expect(isChatMember('conv_g2', 'u3')).toBe(true);
    expect(isChatMember('g-nn1', 'stranger')).toBe(false);
    expect(isChatMember('unknown_room', 'u1')).toBe(false);
  });

  it('lets a trusted server path add members for a live group', () => {
    rememberChatMembers('g_live', ['host', 'ana']);
    expect(isChatMember('g_live', 'ana')).toBe(true);
    expect(isChatMember('conv_g_live', 'host')).toBe(true);
    expect(isChatMember('unknown_room', 'host')).toBe(false);
  });
});
