import type { Event } from '../../types';
import { getEventDateRange } from '../eventCalendarExport';
import { haversineKm } from '../haversine';
import { isLiveCatalogEvent } from '../eventDisplay';
import { eventSetting } from './setting';

const BUFFER_MS = 60 * 60_000;

function overlaps(a: { start: Date; end: Date }, b: { start: Date; end: Date }): boolean {
  return a.start.getTime() - BUFFER_MS < b.end.getTime() && b.start.getTime() - BUFFER_MS < a.end.getTime();
}

/**
 * Other events worth a look from an event page. They never compete with it:
 * nothing overlapping its time (with an hour either side) or the person's own
 * plans. Ranked by shared category and tags, then closeness, then how soon.
 */
export function relatedEvents(
  event: Event,
  events: Event[],
  busy: { start: Date; end: Date }[] = [],
  now = new Date(),
  limit = 8,
  /** The event looks rained off: indoor events the same day come first, as a plan B. */
  rainy = false,
): Event[] {
  const here = getEventDateRange(event);
  const tags = new Set((event.tags ?? []).map((t) => t.toLowerCase()));
  const scored: { e: Event; score: number; start: number }[] = [];
  for (const e of events) {
    if (e.id === event.id || !isLiveCatalogEvent(e)) continue;
    const range = getEventDateRange(e);
    if (!range || range.start <= now) continue;
    const sameDay = here ? range.start.toDateString() === here.start.toDateString() : false;
    const planB = rainy && sameDay && eventSetting(e) === 'indoor';
    if (here && isLiveCatalogEvent(event) && overlaps(here, range) && !planB) continue;
    if (busy.some((b) => overlaps(b, range))) continue;
    let score = planB ? 10 : 0;
    if (e.category === event.category) score += 3;
    score += Math.min(3, (e.tags ?? []).filter((t) => tags.has(t.toLowerCase())).length);
    if (typeof e.lat === 'number' && typeof e.lng === 'number' && typeof event.lat === 'number' && typeof event.lng === 'number') {
      const km = haversineKm(event.lat, event.lng, e.lat, e.lng);
      if (km <= 5) score += 2;
      else if (km <= 15) score += 1;
    }
    if (range.start.getTime() - now.getTime() < 14 * 86_400_000) score += 1;
    scored.push({ e, score, start: range.start.getTime() });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.start - b.start)
    .slice(0, limit)
    .map((x) => x.e);
}
