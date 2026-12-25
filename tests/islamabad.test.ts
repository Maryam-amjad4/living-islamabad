import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gzipSync } from 'node:zlib';
import { forecastHours, hourAt } from '../shared/isb-weather.js';
// @ts-expect-error plain JavaScript, run by Cloudflare
import { onRequestGet as weather } from '../functions/api/weather.js';
// @ts-expect-error plain JavaScript, run by Cloudflare
import { onRequestGet as buses } from '../functions/api/buses.js';
import { daysLeft, expiry, validBook } from '../web/src/live/timetable.ts';
import { unzip } from '../web/src/engine/codec.ts';

const NOW = Date.parse('2026-12-25T09:20:00Z'), H = 3600e3;
const row = (t: number, symbol = 'cloudy', mm = 0, cover = 90) => ({ time: new Date(t).toISOString(), data: { instant: { details: { air_temperature: 12.5, cloud_area_fraction: cover, wind_speed: 2, wind_from_direction: 300 } }, next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: mm } } } });
const met = (rows = Array.from({ length: 12 }, (_, i) => row(NOW - 20 * 60e3 + i * H))) => ({ properties: { meta: { updated_at: new Date(NOW - 2 * H).toISOString(), units: { air_temperature: 'celsius', wind_speed: 'm/s', precipitation_amount: 'mm' } }, timeseries: rows } });
const openMeteo = () => ({ current: { time: Math.floor(Date.now() / 1000), interval: 900, temperature_2m: 14, cloud_cover: 10, precipitation: 0, snowfall: 0, wind_speed_10m: 1, wind_direction_10m: 90, weather_code: 0 } });

/** Cloudflare's cache, honouring max-age against the test's clock. */
function edge(answer: (url: string) => Response) {
  const kept = new Map<string, { r: Response; until: number }>(), calls: string[] = [];
  vi.stubGlobal('caches', { default: {
    match: async (k: Request) => { const e = kept.get(k.url); return e && e.until > Date.now() ? e.r.clone() : undefined; },
    put: async (k: Request, r: Response) => { kept.set(k.url, { r, until: Date.now() + 1000 * +/max-age=(\d+)/.exec(r.headers.get('cache-control')!)![1] }); },
  } });
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => { if (init?.redirect === 'error') throw new TypeError('Cloudflare does not support redirect: error'); calls.push(new URL(u).hostname); return answer(u); });
  const ask = async (fn: any, path: string) => { const w: Promise<unknown>[] = []; const r = await fn({ request: new Request('https://x.test' + path), waitUntil: (p: Promise<unknown>) => w.push(p) }); await Promise.all(w); return r.json(); };
  return { calls, weather: () => ask(weather, '/api/weather'), buses: () => ask(buses, '/api/buses') };
}
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Islamabad weather', () => {
  it('uses Open-Meteo while it answers', async () => {
    const e = edge(() => Response.json(openMeteo())), w = await e.weather();
    expect([w.source, w.tempC, w.t]).toEqual(['Open-Meteo', 14, NOW]);
    await e.weather(); expect(e.calls).toEqual(['api.open-meteo.com']);
  });
  it('turns to MET Norway when Open-Meteo refuses, and leaves Open-Meteo alone for an hour', async () => {
    const e = edge((u) => (u.includes('open-meteo') ? new Response('', { status: 429 }) : Response.json(met())));
    const w = await e.weather(); expect([w.source, w.t, w.wx]).toEqual(['MET Norway', NOW - 20 * 60e3, 'overcast']);
    vi.setSystemTime(NOW + 50 * 60e3); await e.weather(); expect(e.calls).toEqual(['api.open-meteo.com', 'api.met.no']);
    // the stored forecast moves to its own next hour, and is not fetched again inside three hours
    vi.setSystemTime(NOW + 170 * 60e3); const later = await e.weather(); expect(later.t).toBe(NOW - 20 * 60e3 + 3 * H);
    expect(e.calls.filter((c) => c === 'api.met.no').length).toBe(1);
  });
  it('says unavailable when both fail, without asking again at once', async () => {
    const e = edge(() => new Response('', { status: 500 }));
    expect(await e.weather()).toEqual({ unavailable: true }); await e.weather(); expect(e.calls.length).toBe(2);
  });
  it('reads rain, snow and thunder, and refuses old or malformed forecasts', () => {
    const wx = (s: string, mm: number, cover = 90) => forecastHours(met([row(NOW, s, mm, cover)]), NOW)[0];
    expect([wx('rain', 1.2).wx, wx('lightsnow', 0.5).snowMmH, wx('heavyrainandthunder', 4).wx, wx('fair_day', 0, 10).wx]).toEqual(['rain', 3.5, 'thunder', 'clear']);
    const old = met(); old.properties.meta.updated_at = new Date(NOW - 30 * H).toISOString(); expect(() => forecastHours(old, NOW)).toThrow();
    const bad = row(NOW); bad.data.instant.details.air_temperature = 400; expect(() => forecastHours(met([bad]), NOW)).toThrow();
    expect(hourAt(forecastHours(met([row(NOW - 30 * 60e3)]), NOW), NOW + H)).toBeUndefined();
  });
});

describe('Islamabad timetable', () => {
  const book = () => ({ end: '2027-01-11', days: { d: ['2026-12-25'] }, bounds: { north: 1, south: 0, east: 1, west: 0 }, paths: { p: [[0, 1, 1], [9, 1, 2]] }, trips: [['FR-06', 'p', 'd', [[0, 1, 0, 5, 9, 6]]]] as any[] });
  it('accepts a whole timetable and refuses a damaged one', () => {
    expect(validBook(book())).toBe(true);
    for (const spoil of [(b: any) => (b.trips = []), (b: any) => (b.end = 'soon'), (b: any) => (b.trips[0][1] = 'gone'), (b: any) => (b.paths.p[0][0] = null), (b: any) => delete b.bounds]) { const b = book(); spoil(b); expect(validBook(b)).toBe(false); }
    expect(validBook({ unavailable: true })).toBe(false); expect(validBook({})).toBe(false);
  });
  it('warns in the last three days and never claims service afterwards', () => {
    expect(daysLeft('2026-12-25', '2027-01-11')).toBe(17);
    expect(['2027-01-07', '2027-01-08', '2027-01-10', '2027-01-11', '2027-01-12'].map((d) => expiry(d, '2027-01-11'))).toEqual(['', 'Schedule ends in 3 days', 'Schedule ends in 1 day', 'Schedule ends today', 'Schedule expired']);
  });
  it('serves the weekly release, and says so when there is none', async () => {
    const e = edge(() => Response.json(book())); expect((await e.buses()).end).toBe('2027-01-11'); await e.buses(); expect(e.calls).toEqual(['github.com']);
    expect(await edge(() => new Response('', { status: 404 })).buses()).toEqual({ unavailable: true });
  });
});

describe('baked files from a plain host', () => {
  it('opens gzipped files and leaves opened ones alone', async () => {
    const raw = new TextEncoder().encode('LBH2 terrain'), z = gzipSync(raw), buf = z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength) as ArrayBuffer;
    expect(new Uint8Array(await unzip(buf))).toEqual(raw); expect(await unzip(raw.buffer as ArrayBuffer)).toBe(raw.buffer);
    vi.stubGlobal('DecompressionStream', undefined); expect(new Uint8Array(await unzip(buf))).toEqual(raw);
  });
});
