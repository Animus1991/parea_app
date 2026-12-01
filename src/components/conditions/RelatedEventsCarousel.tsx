import { useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../../store';
import { useLanguage } from '../../lib/i18n';
import { formatPlanWhen } from '../../lib/dateLocale';
import { formatLocationArea, isLiveCatalogEvent } from '../../lib/eventDisplay';
import { getEventDateRange } from '../../lib/eventCalendarExport';
import { relatedEvents } from '../../lib/conditions/related';
import { buildAdvice } from '../../lib/conditions/advice';
import { eventSetting } from '../../lib/conditions/setting';
import { worstHourBetween } from '../../lib/conditions/weather';
import { useForecast } from '../../hooks/useConditions';
import { EventCoverImg } from '../common/EventCoverImg';
import type { Event } from '../../types';

/**
 * «Μπορεί να σου αρέσουν»: a quiet row at the foot of the event page. Nothing in
 * it clashes with this event or with your own plans, so it adds options
 * instead of competing for the same evening.
 */
export function RelatedEventsCarousel({ event }: { event: Event }) {
  const { t, language } = useLanguage();
  const events = useStore((s) => s.events);
  const groups = useStore((s) => s.groups);
  const me = useStore((s) => s.currentUser);
  const rail = useRef<HTMLOListElement>(null);
  const { forecast } = useForecast(event.lat, event.lng);
  const range = getEventDateRange(event);
  const hour = range ? worstHourBetween(forecast, range.start, range.end) : null;
  const rainy = Boolean(
    range && hour && eventSetting(event) === 'outdoor' && buildAdvice({ setting: 'outdoor', hour, start: range.start, end: range.end }).weatherRisk,
  );

  const items = useMemo(() => {
    const busy = me
      ? groups
          .filter((g) => g.members.includes(me.id) && (g.status === 'pending' || g.status === 'confirmed') && g.eventId !== event.id)
          .map((g) => events.find((e) => e.id === g.eventId))
          .map((e) => (e ? getEventDateRange(e) : null))
          .filter((r): r is { start: Date; end: Date } => Boolean(r))
      : [];
    return relatedEvents(event, events, busy, new Date(), 8, rainy);
  }, [event, events, groups, me, rainy]);

  if (items.length < 2) return null;
  const scroll = (dir: 1 | -1) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <section aria-labelledby="related-title" className="mt-6 md:mt-8" data-related-events="">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="related-title" className="text-sm font-bold text-ink">
          {!isLiveCatalogEvent(event)
            ? t('Αντί γι’ αυτή', 'Instead of this one')
            : rainy
              ? t('Αν βρέξει: σε κλειστό χώρο, και άλλες μέρες', 'If it rains: indoors, and on other days')
              : t('Μπορεί να σου αρέσουν, άλλες μέρες', 'You may also like, on other days')}
        </h2>
        <div className="hidden gap-1 md:flex">
          <button type="button" onClick={() => scroll(-1)} aria-label={t('Προηγούμενες', 'Previous')} className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink hover:bg-surface">
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label={t('Επόμενες', 'Next')} className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink hover:bg-surface">
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
      <ol ref={rail} className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
        {items.map((e) => (
          <li key={e.id} className="w-56 shrink-0 snap-start">
            <Link
              to={`/events/${e.id}`}
              className="block overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <EventCoverImg event={e} loading="lazy" className="h-28 w-full object-cover" />
              <span className="block p-3">
                <span className="block text-xs font-bold text-accent-strong">{formatPlanWhen(e.date, e.time, language)}</span>
                <span className="mt-0.5 line-clamp-2 block text-sm font-bold text-ink">{e.title}</span>
                <span className="mt-0.5 block truncate text-xs font-medium text-ink-muted">{formatLocationArea(e.locationArea, language)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
