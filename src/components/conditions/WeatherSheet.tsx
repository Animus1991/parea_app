import { useNavigate } from 'react-router-dom';
import { LocateFixed } from 'lucide-react';
import { Modal } from '../common/Modal';
import { useStore } from '../../store';
import { useLanguage } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import { formatPlanWhen, formatPlanWhenDay } from '../../lib/dateLocale';
import { getEventDateRange } from '../../lib/eventCalendarExport';
import { isLiveCatalogEvent } from '../../lib/eventDisplay';
import { parseDurationHours } from '../../lib/miniOutings';
import { buildAdvice } from '../../lib/conditions/advice';
import { eventSetting } from '../../lib/conditions/setting';
import { hourKey, weatherKind, WEATHER_LABEL, worstHourBetween, type Forecast } from '../../lib/conditions/weather';
import { useForecast, useMyLocation } from '../../hooks/useConditions';
import type { Event } from '../../types';
import { WeatherIcon } from './WeatherIcon';

const LEVEL_DOT = { good: 'bg-emerald-500', watch: 'bg-amber-500', risk: 'bg-rose-500' } as const;

function PlanWeatherRow({ event, onOpen }: { event: Event; onOpen: () => void }) {
  const { t, language } = useLanguage();
  const { forecast } = useForecast(event.lat, event.lng);
  const range = getEventDateRange(event);
  const start = range?.start ?? null;
  const end = range?.end ?? (start ? new Date(start.getTime() + parseDurationHours(event.duration) * 3_600_000) : null);
  const hour = start && end ? worstHourBetween(forecast, start, end) : null;
  const kind = hour ? weatherKind(hour.code) : null;
  const advice = start ? buildAdvice({ setting: eventSetting(event), hour, start }) : null;
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface">
        <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', advice ? LEVEL_DOT[advice.level] : 'bg-border')} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-ink">{event.title}</span>
          <span className="block text-xs font-medium text-ink-muted">{formatPlanWhen(event.date, event.time, language)}</span>
        </span>
        {hour && kind ? (
          <span className="flex shrink-0 items-center gap-1 text-xs font-bold tabular-nums text-ink">
            <WeatherIcon kind={kind} isDay={hour.isDay} className="h-4 w-4" />
            {hour.tempC}°{hour.rainChance >= 30 ? ` · ${hour.rainChance}%` : ''}
          </span>
        ) : (
          <span className="shrink-0 text-xs font-medium text-ink-muted">{t('χωρίς πρόγνωση ακόμη', 'no forecast yet')}</span>
        )}
      </button>
    </li>
  );
}

function Now({ forecast }: { forecast: Forecast }) {
  const { t } = useLanguage();
  const now = forecast.current;
  if (!now) return null;
  const kind = weatherKind(now.code);
  return (
    <div className="flex items-center gap-4">
      <WeatherIcon kind={kind} isDay={now.isDay} className="h-10 w-10" />
      <div>
        <p className="text-3xl font-extrabold tabular-nums text-ink">{now.tempC}°</p>
        <p className="text-sm font-bold text-ink">{t(WEATHER_LABEL[kind].el, WEATHER_LABEL[kind].en)}</p>
        <p className="text-xs font-medium text-ink-muted">
          {t('Αίσθηση', 'Feels like')} {now.feelsC}° · {t('αέρας', 'wind')} {now.windKmh} km/h
        </p>
      </div>
    </div>
  );
}

/**
 * The Home weather badge, opened: now, the next hours, the next days, and how
 * the weather looks for your own upcoming plans. Real Open-Meteo data only.
 */
export function WeatherSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const location = useMyLocation();
  const place = location.position ?? { lat: 37.9838, lng: 23.7275 };
  const { forecast, status } = useForecast(place.lat, place.lng);
  const me = useStore((s) => s.currentUser);
  const groups = useStore((s) => s.groups);
  const events = useStore((s) => s.events);

  const nowKey = hourKey(new Date());
  const nextHours = forecast ? forecast.hours.filter((h) => h.time >= nowKey).filter((_, i) => i % 2 === 0).slice(0, 8) : [];
  const nextDays = forecast ? forecast.days.slice(0, 5) : [];
  const weekAhead = Date.now() + 7 * 86_400_000;
  const myPlans = me
    ? groups
        .filter((g) => g.members.includes(me.id) && (g.status === 'pending' || g.status === 'confirmed'))
        .map((g) => events.find((e) => e.id === g.eventId))
        .filter((e): e is Event => Boolean(e && isLiveCatalogEvent(e) && eventSetting(e) !== 'online'))
        .filter((e) => {
          const s = getEventDateRange(e)?.start.getTime() ?? 0;
          return s > Date.now() && s < weekAhead;
        })
        .sort((a, b) => (getEventDateRange(a)?.start.getTime() ?? 0) - (getEventDateRange(b)?.start.getTime() ?? 0))
        .filter((e, i, list) => list.findIndex((x) => x.id === e.id) === i)
        .slice(0, 3)
    : [];

  return (
    <Modal open={open} onClose={onClose} title={t('Καιρός', 'Weather')} size="md">
      <div className="space-y-5" data-weather-sheet="">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-ink-muted">{location.status === 'on' ? t('Κοντά σου', 'Near you') : t('Αθήνα', 'Athens')}</p>
          {location.status !== 'on' && location.status !== 'unsupported' && (
            <button
              type="button"
              onClick={location.enable}
              disabled={location.status === 'asking'}
              className="tap-area inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-bold text-ink hover:bg-surface disabled:opacity-60"
            >
              <LocateFixed className="h-3.5 w-3.5" aria-hidden />
              {location.status === 'asking' ? t('Περιμένω την άδεια…', 'Waiting for permission…') : t('Χρήση της τοποθεσίας μου', 'Use my location')}
            </button>
          )}
        </div>

        {forecast ? (
          <>
            <Now forecast={forecast} />
            {nextHours.length > 0 && (
              <section aria-label={t('Επόμενες ώρες', 'Next hours')}>
                {/* A scrolling strip with no controls inside: it takes focus so keyboards can scroll it (axe). */}
                <ol
                  // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                  tabIndex={0}
                  aria-label={t('Επόμενες ώρες, κύλισε οριζόντια', 'Next hours, scroll sideways')}
                  className="-mx-1 flex gap-1 overflow-x-auto rounded-xl pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {nextHours.map((h) => {
                    const k = weatherKind(h.code);
                    return (
                      <li key={h.time} className="flex min-w-[3.25rem] flex-col items-center gap-1 rounded-xl px-1 py-2 text-xs">
                        <span className="font-medium text-ink-muted">{h.time.slice(11, 16)}</span>
                        <WeatherIcon kind={k} isDay={h.isDay} className="h-4 w-4" />
                        <span className="font-bold tabular-nums text-ink">{h.tempC}°</span>
                        <span className={cn('tabular-nums font-medium', h.rainChance >= 30 ? 'text-sky-700 dark:text-sky-300' : 'text-ink-muted')}>
                          {h.rainChance}%
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}
            {nextDays.length > 0 && (
              <section aria-label={t('Επόμενες μέρες', 'Next days')}>
                <ul className="divide-y divide-border">
                  {nextDays.map((d) => {
                    const k = weatherKind(d.code);
                    return (
                      <li key={d.date} className="flex items-center gap-3 py-2 text-sm">
                        <span className="w-24 shrink-0 font-medium text-ink">{formatPlanWhenDay(d.date, language)}</span>
                        <WeatherIcon kind={k} className="h-4 w-4" />
                        <span className="flex-1 text-xs font-medium text-ink-muted">{t(WEATHER_LABEL[k].el, WEATHER_LABEL[k].en)}</span>
                        <span className="text-xs font-medium tabular-nums text-ink-muted">{d.rainChance}%</span>
                        <span className="w-16 text-right font-bold tabular-nums text-ink">
                          {d.maxC}° <span className="font-medium text-ink-muted">{d.minC}°</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </>
        ) : status === 'loading' ? (
          <div role="status" className="h-24 animate-pulse rounded-xl bg-surface">
            <span className="sr-only">{t('Φόρτωση καιρού', 'Loading weather')}</span>
          </div>
        ) : (
          <p className="rounded-xl bg-surface p-3 text-sm font-medium text-ink">
            {t('Ο καιρός δεν είναι διαθέσιμος αυτή τη στιγμή. Δεν δείχνουμε εκτίμηση στη θέση του.', 'The weather is unavailable right now. We do not show a guess instead.')}
          </p>
        )}

        {myPlans.length > 0 && (
          <section aria-labelledby="weather-plans-title">
            <h3 id="weather-plans-title" className="mb-1 text-xs font-bold text-ink-muted">{t('Τα σχέδιά σου αυτή την εβδομάδα', 'Your plans this week')}</h3>
            <ul>
              {myPlans.map((e) => (
                <PlanWeatherRow
                  key={e.id}
                  event={e}
                  onOpen={() => {
                    onClose();
                    navigate(`/events/${e.id}#conditions`);
                  }}
                />
              ))}
            </ul>
          </section>
        )}

        <p className="text-2xs font-medium text-ink-muted">
          {forecast
            ? `${t('Πηγή: Open-Meteo · ενημέρωση', 'Source: Open-Meteo · updated')} ${new Date(forecast.fetchedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })}`
            : t('Πηγή: Open-Meteo', 'Source: Open-Meteo')}
          {location.status === 'on' ? ` · ${t('η τοποθεσία σου μένει σε αυτή τη συσκευή', 'your location stays on this device')}` : ''}
        </p>
      </div>
    </Modal>
  );
}
