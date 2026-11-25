/** A place the user can pick as their city. */
export interface Place {
  id: number;
  name: string;
  /** State/province, e.g. "West Bengal". */
  region: string | null;
  country: string;
  /** ISO 3166-1 alpha-2, e.g. "IN". */
  countryCode: string;
  lat: number;
  lon: number;
  /** What we show and store, e.g. "Kolkata, West Bengal" or "Dubai, Dubai, United Arab Emirates". */
  label: string;
}

/**
 * Turns a typed city name into places. Behind an interface so the provider (Open-Meteo today,
 * free for non-commercial use only) can be swapped before the app makes money.
 */
export interface Geocoder {
  searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]>;
}
