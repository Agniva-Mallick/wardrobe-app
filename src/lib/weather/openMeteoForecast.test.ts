import { describe, expect, it, vi } from 'vitest';
import { createOpenMeteoForecast } from './openMeteoForecast';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const kolkata = { lat: 22.5726459, lon: 88.3638953 };

describe('openMeteoForecast', () => {
  it('asks for one local day at rounded coordinates and maps the hours', async () => {
    const fetchFn = vi.fn<(url: string) => Promise<Response>>(() =>
      Promise.resolve(
        jsonResponse({
          hourly: {
            time: ['2026-12-15T08:00', '2026-12-15T09:00', '2026-12-15T10:00'],
            temperature_2m: [18.5, 20, null],
            apparent_temperature: [17, null, 22],
            relative_humidity_2m: [70, 65, 60],
            precipitation_probability: [10, null, 0],
          },
        }),
      ),
    );

    const day = await createOpenMeteoForecast(fetchFn).forecastDay(kolkata, '2026-12-15');

    const url = new URL(fetchFn.mock.calls[0]?.[0] ?? '');
    expect(url.searchParams.get('latitude')).toBe('22.57');
    expect(url.searchParams.get('longitude')).toBe('88.36');
    expect(url.searchParams.get('timezone')).toBe('auto');
    expect(url.searchParams.get('start_date')).toBe('2026-12-15');
    expect(url.searchParams.get('end_date')).toBe('2026-12-15');
    // The hour with no temperature is dropped; missing feels-like/rain fall back sensibly.
    expect(day).toEqual({
      date: '2026-12-15',
      hours: [
        { hour: 8, temperatureC: 18.5, feelsLikeC: 17, humidity: 70, rainChance: 10 },
        { hour: 9, temperatureC: 20, feelsLikeC: 20, humidity: 65, rainChance: 0 },
      ],
    });
  });

  it('returns null for a day outside the forecast range (HTTP 400)', async () => {
    const fetchFn = vi.fn(() =>
      Promise.resolve(jsonResponse({ error: true, reason: 'out of allowed range' }, 400)),
    );
    expect(await createOpenMeteoForecast(fetchFn).forecastDay(kolkata, '2027-03-01')).toBeNull();
  });

  it('throws on a server error so the caller can retry', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(jsonResponse({}, 503)));
    await expect(
      createOpenMeteoForecast(fetchFn).forecastDay(kolkata, '2026-12-15'),
    ).rejects.toThrow('HTTP 503');
  });

  it('credits Open-Meteo', () => {
    expect(createOpenMeteoForecast().attribution.url).toBe('https://open-meteo.com/');
  });
});
