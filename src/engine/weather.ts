import { ENGINE_CONFIG } from './config';
import type { Weather } from './types';

const W = ENGINE_CONFIG.weather;

/** One forecast hour (local time), as a weather provider gives it. */
export interface HourlyWeather {
  /** 0–23, local time. */
  hour: number;
  /** Feels-like temperature if the provider has it, else air temperature. */
  temperatureC: number;
  humidity: number;
  rainChance: number;
}

/**
 * The weather that matters for an occasion: only the hours it happens in (sangeet is in the
 * evening, so a 36°C afternoon doesn't rule out a silk kurta). End hour is exclusive. Returns
 * null when the forecast has no hours in the window.
 */
export function summariseWeather(
  hours: readonly HourlyWeather[],
  window: readonly [start: number, end: number],
): Weather | null {
  const [start, end] = window;
  const inWindow = hours.filter((h) => h.hour >= start && h.hour < end);
  if (inWindow.length === 0) return null;
  const temps = inWindow.map((h) => h.temperatureC);
  return {
    maxC: Math.max(...temps),
    minC: Math.min(...temps),
    humidity: inWindow.reduce((sum, h) => sum + h.humidity, 0) / inWindow.length,
    rainChance: Math.max(...inWindow.map((h) => h.rainChance)),
  };
}

export interface WeatherFlags {
  /** 26–30°C: medium-warm layers already feel heavy. */
  warm: boolean;
  hot: boolean;
  humid: boolean;
  /** Hot enough that warmth-3 items are ruled out. */
  scorching: boolean;
  cold: boolean;
  rainLikely: boolean;
  rainPossible: boolean;
}

export function weatherFlags(weather: Weather): WeatherFlags {
  const hot = weather.maxC >= W.hotC;
  return {
    warm: !hot && weather.maxC >= W.warmC,
    hot,
    humid: hot && weather.humidity >= W.humidPercent,
    scorching: weather.maxC >= W.heatExcludeWarmC,
    cold: weather.minC < W.coldC,
    rainLikely: weather.rainChance >= W.rainHardPercent,
    rainPossible: weather.rainChance >= W.rainSoftPercent,
  };
}
