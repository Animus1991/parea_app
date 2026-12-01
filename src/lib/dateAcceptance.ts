/** Start a fresh acceptance list for every live group on this event. */
export function groupsAfterReschedule<G extends { eventId: string; status: string; dateAcceptedBy?: string[] }>(
  groups: G[],
  eventId: string,
): G[] {
  return groups.map((group) => {
    if (group.eventId !== eventId || group.status === 'completed') return group;
    return { ...group, status: 'pending', dateAcceptedBy: [] };
  });
}

/** After a date move: confirm the group once every remaining member has accepted. */
export function withDateAcceptance<T extends { members: string[]; dateAcceptedBy?: string[]; status: string }>(
  group: T,
): T {
  if (group.status !== 'pending' || !group.dateAcceptedBy || group.members.length === 0) return group;
  const allIn = group.members.every((id) => group.dateAcceptedBy!.includes(id));
  return allIn ? { ...group, status: 'confirmed' } : group;
}

/** Other devices only see the new catalog date — start a local reconfirm round. */
export function reopenGroupsForMovedEvents<
  G extends { eventId: string; status: string; dateAcceptedBy?: string[] },
  E extends { id: string; date: string; time?: string; scheduleOverride?: boolean },
>(groups: G[], priorEvents: E[], nextEvents: E[]): G[] {
  const priorById = new Map(priorEvents.map((event) => [event.id, event]));
  const moved = new Set(
    nextEvents
      .filter((event) => event.scheduleOverride)
      .filter((event) => {
        const prev = priorById.get(event.id);
        return !prev || prev.date !== event.date || prev.time !== event.time;
      })
      .map((event) => event.id),
  );
  if (moved.size === 0) return groups;
  return groups.map((group) => {
    if (!moved.has(group.eventId) || group.status === 'cancelled') return group;
    if (group.status === 'confirmed' || group.dateAcceptedBy) {
      return { ...group, status: 'pending', dateAcceptedBy: [] };
    }
    return group;
  });
}
