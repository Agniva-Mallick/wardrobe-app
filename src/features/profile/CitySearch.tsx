import { MapPin } from 'lucide-react';
import { useState } from 'react';
import { Spinner } from '@/components/ui/Spinner';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { MIN_PLACE_QUERY_LENGTH, usePlaceSearch } from './usePlaceSearch';

export interface SelectedPlace {
  label: string;
  lat: number;
  lon: number;
}

interface CitySearchProps {
  inputId: string;
  value: SelectedPlace | null;
  onChange: (place: SelectedPlace | null) => void;
  invalid?: boolean;
}

/** Search-as-you-type city picker. Only city-level coordinates are stored, never GPS. */
export function CitySearch({ inputId, value, onChange, invalid = false }: CitySearchProps) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query.trim(), 300);
  const search = usePlaceSearch(debouncedQuery);

  if (value) {
    return (
      <div className="flex min-h-12 items-center gap-3 rounded-xl border border-stone-300 bg-white px-4">
        <MapPin aria-hidden className="size-5 shrink-0 text-brand-700" />
        <span className="flex-1 font-medium">{value.label}</span>
        <button
          type="button"
          className="-mr-2 min-h-11 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          onClick={() => {
            onChange(null);
          }}
        >
          Change
        </button>
      </div>
    );
  }

  const searching = debouncedQuery.length >= MIN_PLACE_QUERY_LENGTH;
  const places = searching ? (search.data ?? []) : [];
  let statusText = '';
  if (searching && search.isFetching && places.length === 0) statusText = 'Searching…';
  else if (searching && search.isError)
    statusText = "Couldn't search right now. Check your connection.";
  else if (searching && search.isSuccess && places.length === 0) statusText = 'No places found.';
  else if (places.length > 0) statusText = `${places.length} places found`;

  return (
    <div>
      <div className="relative">
        <input
          id={inputId}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Search your city, e.g. Kolkata"
          value={query}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
          className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100 aria-invalid:border-red-600"
        />
        {search.isFetching ? (
          <Spinner className="absolute top-3.5 right-3 size-5 text-stone-400" />
        ) : null}
      </div>

      {/* Announces result counts to screen readers without moving focus. */}
      <p
        aria-live="polite"
        className={places.length > 0 ? 'sr-only' : 'mt-2 text-sm text-stone-600'}
      >
        {statusText}
      </p>

      {places.length > 0 ? (
        <ul className="mt-2 divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {places.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-stone-50"
                onClick={() => {
                  onChange({ label: place.label, lat: place.lat, lon: place.lon });
                  setQuery('');
                }}
              >
                <MapPin aria-hidden className="size-4 shrink-0 text-stone-400" />
                {place.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="mt-2 text-xs text-stone-500">
        Place search by{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">
          Open-Meteo
        </a>{' '}
        (GeoNames data).
      </p>
    </div>
  );
}
