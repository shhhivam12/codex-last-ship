import { clamp, mix } from './geo.js';

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const PATH_STOPS = 10;
export const FORECAST_DAYS = 14;

const dayUtc = (time) => time.toISOString().slice(0, 10);

export const clearFrom = ({ low, mid, high }) => (1 - 0.9 * low) * (1 - 0.85 * mid) * (1 - 0.35 * high);

export async function fetchClouds(flight, sights, signal) {
  const stops = Array.from({ length: PATH_STOPS }, (_, i) => flight.at((flight.duration * i) / (PATH_STOPS - 1)));
  const middle = flight.duration / 2;
  const near = sights.map((s) => ({ ...s, min: middle }));
  const all = [...stops, ...near];
  const query = new URLSearchParams({
    latitude: all.map((p) => p.lat.toFixed(2)).join(','),
    longitude: all.map((p) => p.lon.toFixed(2)).join(','),
    hourly: 'cloud_cover_low,cloud_cover_mid,cloud_cover_high',
    timezone: 'UTC',
    start_date: dayUtc(flight.takeoff),
    end_date: dayUtc(new Date(flight.takeoff.getTime() + flight.duration * 60000)),
  });
  const response = await fetch(`${ENDPOINT}?${query}`, { signal });
  if (!response.ok) throw new Error(`Cloud forecast returned ${response.status}`);
  const places = await response.json();
  const start = Date.parse(`${dayUtc(flight.takeoff)}T00:00Z`);

  const read = (place, min) => {
    const hour = Math.round((flight.takeoff.getTime() + min * 60000 - start) / 3600000);
    const i = clamp(hour, 0, place.hourly.time.length - 1);
    const part = (key) => (place.hourly[key][i] ?? 0) / 100;
    return { low: part('cloud_cover_low'), mid: part('cloud_cover_mid'), high: part('cloud_cover_high') };
  };
  const path = stops.map((s, i) => ({ min: s.min, lon: s.lon, lat: s.lat, ...read(places[i], s.min) }));
  const overSight = new Map(sights.map((s, i) => [s.id, (min) => read(places[PATH_STOPS + i], min)]));
  return { path, clearness: (sight, min) => clearFrom(overSight.get(sight.id)(min)) };
}

export function cloudAt(path, min) {
  if (!path) return { low: 0, mid: 0, high: 0 };
  const i = clamp(path.findIndex((p) => p.min >= min), 1, path.length - 1);
  const a = path[i - 1];
  const b = path[i];
  const f = clamp((min - a.min) / (b.min - a.min), 0, 1);
  return { low: mix(a.low, b.low, f), mid: mix(a.mid, b.mid, f), high: mix(a.high, b.high, f) };
}
