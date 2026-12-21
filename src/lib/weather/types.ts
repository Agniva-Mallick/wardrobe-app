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

/** One hour of a day's forecast, in the place's local time. */
export interface ForecastHour {
  /** 0–23, local time at the place. */
  hour: number;
  /** Air temperature, °C. */
  temperatureC: number;
  /** "Feels like" (heat and humidity, or wind chill), °C. Falls back to the air temperature. */
  feelsLikeC: number;
  /** Relative humidity, 0–100. */
  humidity: number;
  /** Chance of rain, 0–100. */
  rainChance: number;
}

export interface DayForecast {
  /** `YYYY-MM-DD`, the place's local calendar day. */
  date: string;
  hours: ForecastHour[];
}

export interface Coordinates {
  lat: number;
  lon: number;
}

/**
 * Hourly weather for one day. Behind an interface for the same reason as `Geocoder`: Open-Meteo's
 * free API is for non-commercial use only (CLAUDE.md), so the provider must be swappable.
 */
export interface WeatherProvider {
  /** Shown on the weather card (most free weather data requires credit). */
  attribution: { label: string; url: string };
  /**
   * The forecast for `date` (`YYYY-MM-DD`) at a place. Null when the provider has no forecast
   * for that day (too far ahead or too far back); throws on network/server errors.
   */
  forecastDay(place: Coordinates, date: string, signal?: AbortSignal): Promise<DayForecast | null>;
  /**
   * What the weather WAS on past days `start`…`end` (inclusive), one entry per day with data.
   * `rainChance` is 0 or 100 per hour (did it rain). Used for "typical weather" (typical.ts).
   */
  pastDays(
    place: Coordinates,
    start: string,
    end: string,
    signal?: AbortSignal,
  ): Promise<DayForecast[]>;
}
