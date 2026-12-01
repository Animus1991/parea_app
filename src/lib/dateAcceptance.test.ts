import { describe, expect, it } from 'vitest';
import { reopenGroupsForMovedEvents, withDateAcceptance } from './dateAcceptance';

describe('date acceptance', () => {
  it('confirms when every remaining member has accepted', () => {
    const pending = {
      members: ['a', 'b'],
      dateAcceptedBy: ['a', 'b'],
      status: 'pending',
    };
    expect(withDateAcceptance(pending).status).toBe('confirmed');
    expect(withDateAcceptance({ ...pending, members: ['a', 'b', 'c'] }).status).toBe('pending');
  });

  it('reopens confirmed groups when a catalog override brings a new slot', () => {
    const groups = reopenGroupsForMovedEvents(
      [{ eventId: 'e1', status: 'confirmed' }],
      [{ id: 'e1', date: '2026-12-05', time: '20:00' }],
      [{ id: 'e1', date: '2026-12-07', time: '19:00', scheduleOverride: true }],
    );
    expect(groups[0]).toMatchObject({ status: 'pending', dateAcceptedBy: [] });
  });

  it('leaves groups alone when the override date did not change', () => {
    const groups = reopenGroupsForMovedEvents(
      [{ eventId: 'e1', status: 'pending', dateAcceptedBy: ['a'] }],
      [{ id: 'e1', date: '2026-12-07', time: '19:00', scheduleOverride: true }],
      [{ id: 'e1', date: '2026-12-07', time: '19:00', scheduleOverride: true }],
    );
    expect(groups[0]).toMatchObject({ status: 'pending', dateAcceptedBy: ['a'] });
  });
});
