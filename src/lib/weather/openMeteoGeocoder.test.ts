import { describe, expect, it, vi } from 'vitest';
import { createOpenMeteoGeocoder } from './openMeteoGeocoder';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const hyderabadPk = {
  id: 1,
  name: 'Hyderabad',
  latitude: 25.39,
  longitude: 68.37,
  country_code: 'PK',
  country: 'Pakistan',
  admin1: 'Sindh',
};
const hyderabadIn = {
  id: 2,
  name: 'Hyderabad',
  latitude: 17.38,
  longitude: 78.46,
  country_code: 'IN',
  country: 'India',
  admin1: 'Telangana',
};

describe('openMeteoGeocoder', () => {
  it('maps results to places and lists Indian matches first', async () => {
    const fetchFn = vi.fn(() =>
      Promise.resolve(jsonResponse({ results: [hyderabadPk, hyderabadIn] })),
    );
    const places = await createOpenMeteoGeocoder(fetchFn).searchPlaces('Hyderabad');

    expect(places.map((p) => p.label)).toEqual([
      'Hyderabad, Telangana',
      'Hyderabad, Sindh, Pakistan',
    ]);
    expect(places[0]).toMatchObject({ lat: 17.38, lon: 78.46, countryCode: 'IN' });
  });

  it('sends a trimmed name and asks for English results', async () => {
    const fetchFn = vi.fn<(input: string) => Promise<Response>>(() =>
      Promise.resolve(jsonResponse({})),
    );
    await createOpenMeteoGeocoder(fetchFn).searchPlaces('  Kolkata ');

    const url = new URL(fetchFn.mock.calls[0]?.[0] ?? '');
    expect(url.searchParams.get('name')).toBe('Kolkata');
    expect(url.searchParams.get('language')).toBe('en');
  });

  it('returns no places when nothing matches (Open-Meteo omits `results`)', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(jsonResponse({ generationtime_ms: 0.4 })));
    await expect(createOpenMeteoGeocoder(fetchFn).searchPlaces('zzzz')).resolves.toEqual([]);
  });

  it('skips the network for queries shorter than 2 characters', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(jsonResponse({})));
    await createOpenMeteoGeocoder(fetchFn).searchPlaces(' k ');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('does not repeat the region when it equals the city name (e.g. Delhi)', async () => {
    const delhi = { ...hyderabadIn, id: 3, name: 'Delhi', admin1: 'Delhi' };
    const fetchFn = vi.fn(() => Promise.resolve(jsonResponse({ results: [delhi] })));
    const [place] = await createOpenMeteoGeocoder(fetchFn).searchPlaces('Delhi');
    expect(place?.label).toBe('Delhi');
  });

  it('throws on HTTP errors and on unexpected response shapes', async () => {
    const failing = vi.fn(() => Promise.resolve(jsonResponse({ error: true }, 500)));
    await expect(createOpenMeteoGeocoder(failing).searchPlaces('Pune')).rejects.toThrow('HTTP 500');

    const malformed = vi.fn(() => Promise.resolve(jsonResponse({ results: [{ name: 'Pune' }] })));
    await expect(createOpenMeteoGeocoder(malformed).searchPlaces('Pune')).rejects.toThrow();
  });
});
