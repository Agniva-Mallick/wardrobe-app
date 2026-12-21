import { CloudOff, CloudRain, CloudSun, Sun, ThermometerSnowflake } from 'lucide-react';
import type { OccasionId } from '@/domain/occasions';
import { rulesFor } from '@/engine/occasionRules';
import { weatherProvider } from './api';
import { hoursLabel, weatherSummary, type DayWeather, type WeatherSummary } from './suggestionData';

interface WeatherCardProps {
  occasion: OccasionId;
  city: string | null;
  weather: { data: DayWeather | null | undefined; isLoading: boolean };
  /** What to say when there's no weather at all. */
  emptyText?: string;
}

function WeatherIcon({ summary }: { summary: WeatherSummary }) {
  const className = 'mt-0.5 size-8 shrink-0 text-amber-500';
  if (summary.rainChance >= 40) return <CloudRain aria-hidden className={className} />;
  if (summary.minC < 18) return <ThermometerSnowflake aria-hidden className={className} />;
  if (summary.maxC >= 30) return <Sun aria-hidden className={className} />;
  return <CloudSun aria-hidden className={className} />;
}

/** The weather during the occasion's hours: the same window the engine dresses you for. */
export function WeatherCard({
  occasion,
  city,
  weather,
  emptyText = "No forecast right now, so these suggestions don't account for the weather.",
}: WeatherCardProps) {
  const rules = rulesFor(occasion);
  const summary = weatherSummary(weather.data, rules.hours);
  // The engine only looks at these hours (a sangeet's evening, not the afternoon heat).
  const when = `For ${rules.phrase}, ${hoursLabel(rules.hours)}`;

  if (weather.isLoading) {
    return (
      <section
        aria-busy="true"
        aria-label="Weather"
        className="h-24 animate-pulse rounded-2xl bg-stone-200"
      />
    );
  }

  if (!summary) {
    return (
      <section
        aria-label="Weather"
        className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm text-stone-600"
      >
        <CloudOff aria-hidden className="size-6 shrink-0 text-stone-400" />
        <p>{emptyText}</p>
      </section>
    );
  }

  const range =
    summary.minC === summary.maxC
      ? `${String(summary.maxC)}°C`
      : `${String(summary.minC)}–${String(summary.maxC)}°C`;
  // Feels-like is what the engine uses; worth showing when humidity makes it hotter.
  const feels =
    summary.feelsMaxC >= summary.maxC + 2 ? `feels like ${String(summary.feelsMaxC)}°C` : null;
  const { attribution } = weatherProvider;

  return (
    <section aria-label="Weather" className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <WeatherIcon summary={summary} />
        <div className="min-w-0">
          {weather.data?.kind === 'typical' ? (
            // Never pass last year's numbers off as a forecast.
            <p className="text-xs font-semibold tracking-wide text-amber-800 uppercase">
              Typical weather · not a forecast
            </p>
          ) : null}
          <p className="text-lg font-semibold">
            {range}
            {feels ? (
              <span className="ml-2 text-sm font-normal text-stone-600">{feels}</span>
            ) : null}
          </p>
          <p className="text-sm text-stone-600">
            Rain {summary.rainChance}% · Humidity {summary.humidity}%
          </p>
          <p className="mt-0.5 text-xs text-stone-500">
            {city ? `${city} · ` : ''}
            {when}
          </p>
        </div>
      </div>
      <p className="mt-2 text-right text-xs text-stone-500">
        <a
          href={attribution.url}
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-stone-700"
        >
          {attribution.label}
        </a>
      </p>
    </section>
  );
}
