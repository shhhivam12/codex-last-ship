// Turns raw OpenSky track files into the compact flight paths the app ships with.
// Usage: node scripts/build-tracks.mjs <raw-dir> <flights.json> <capture-date>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AIRPORTS } from '../src/data/airports.js';
import { distanceKm, interpolate } from '../src/lib/geo.js';

const [rawDir, flightsFile, capturedOn] = process.argv.slice(2);
const MAX_GAP_KM = 40;
const KEEP_EVERY_KM = 9;

const load = (name) => {
  const raw = JSON.parse(readFileSync(join(rawDir, name)));
  const points = raw.path
    .filter((p) => p[1] && p[2])
    .map(([time, lat, lon, alt]) => ({ min: time / 60, lon, lat, km: Math.max(0, (alt ?? 0) / 1000) }));
  return { callsign: raw.callsign.trim(), points };
};

// Drops whatever the aircraft flew before this take-off.
const fromTakeoff = (points, origin) => {
  const onRunway = points.findLastIndex((p) => p.km < 1.6 && distanceKm(p, origin) < 14);
  return onRunway > 0 ? points.slice(onRunway) : points;
};

const nearestTo = (points, target) =>
  points.reduce((best, p, i) => (distanceKm(p, target) < distanceKm(points[best], target) ? i : best), 0);

// Joins the recorded part of a flight to the airport it was heading for, when reception ended early.
const spliceArrival = (main, arrival) => {
  const last = main.at(-1);
  const from = nearestTo(arrival, last);
  const legKm = distanceKm(last, arrival[from]);
  const offset = last.min + legKm / 13.5 - arrival[from].min;
  return [...main, ...arrival.slice(from + 1).map((p) => ({ ...p, min: p.min + offset }))];
};

const finishAt = (points, airport) => {
  const last = points.at(-1);
  const km = distanceKm(last, airport);
  if (km < 6) return points;
  return [...points, { ...airport, km: 0.2, min: last.min + km / Math.max(5, 5 + last.km) }];
};

const densify = (points) =>
  points.flatMap((p, i) => {
    const next = points[i + 1];
    if (!next) return [p];
    const steps = Math.max(1, Math.ceil(distanceKm(p, next) / MAX_GAP_KM));
    return Array.from({ length: steps }, (_, s) => ({
      ...interpolate(p, next, s / steps),
      km: p.km + ((next.km - p.km) * s) / steps,
      min: p.min + ((next.min - p.min) * s) / steps,
    }));
  });

const thin = (points) => {
  const kept = [points[0]];
  for (const p of points.slice(1, -1)) {
    const gap = p.km < 4 ? KEEP_EVERY_KM / 3 : KEEP_EVERY_KM;
    if (distanceKm(kept.at(-1), p) >= gap && p.min > kept.at(-1).min) kept.push(p);
  }
  return [...kept, points.at(-1)];
};

const sources = JSON.parse(readFileSync(join(rawDir, 'sources.json')));
const tracks = {};
for (const [route, { main, arrival }] of Object.entries(sources)) {
  const destination = AIRPORTS[route.slice(4)];
  const flown = load(main);
  let points = fromTakeoff(flown.points, AIRPORTS[route.slice(0, 3)]);
  const landing = arrival && distanceKm(points.at(-1), destination) > 25 ? load(arrival) : null;
  if (landing) points = spliceArrival(points, landing.points);
  points = thin(densify(finishAt(points, destination)));
  const start = points[0].min;
  tracks[route] = {
    callsign: flown.callsign,
    landingFrom: landing?.callsign,
    capturedOn,
    points: points.map((p) => [+p.lon.toFixed(4), +p.lat.toFixed(4), +p.km.toFixed(2), +(p.min - start).toFixed(1)]),
  };
  console.log(route, flown.callsign, points.length, 'points', Math.round(points.at(-1).min - start), 'min');
}
writeFileSync('src/data/tracks.json', JSON.stringify(tracks));

const flights = JSON.parse(readFileSync(flightsFile));
writeFileSync('src/data/flights.json', JSON.stringify(flights));
console.log(readdirSync('src/data'));
