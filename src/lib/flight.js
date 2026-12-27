import { getPosition } from 'suncalc';
import { bearing, clamp, depressionDeg, distanceKm, interpolate, mix, smoothstep, wrap180 } from './geo.js';

export const TAXI_MIN = 15;
const GLARE = 0.3;
const WINDOW_REACH = 0.55; // sine of the angle off the nose: the pane shows roughly 33° to 147°
const FAR_SIGHT_KM = 300;
const rad = (d) => (d * Math.PI) / 180;

export const sideOf = (relative) => (Math.sin(rad(relative)) < 0 ? 'left' : 'right');
export const other = (side) => (side === 'left' ? 'right' : 'left');

export function takeoffTime(date, departs) {
  return new Date(new Date(`${date}T${departs}:00+05:30`).getTime() + TAXI_MIN * 60000);
}

// How strongly sunlight comes through a side window, and through which one.
export function sunThrough(time, place, heading) {
  const { azimuth, altitude } = getPosition(time, place.lat, place.lon);
  const horizonDip = 0.0293 * Math.sqrt(Math.max(0, place.km) * 1000);
  const relative = wrap180(azimuth - heading);
  const up = altitude > -horizonDip;
  const strength = up ? Math.abs(Math.sin(rad(relative))) * Math.cos(rad(altitude)) : 0;
  return { azimuth, altitude, relative, up, strength, side: sideOf(relative), glare: strength > GLARE };
}

export function createFlight({ track, date, departs }) {
  const points = track.points.map(([lon, lat, km, min]) => ({ lon, lat, km, min }));
  const duration = points.at(-1).min;
  const takeoff = takeoffTime(date, departs);

  const place = (min) => {
    const m = clamp(min, 0, duration);
    let i = points.findIndex((p) => p.min >= m);
    if (i < 1) i = 1;
    const a = points[i - 1];
    const b = points[i];
    const f = (m - a.min) / Math.max(1e-6, b.min - a.min);
    return { ...interpolate(a, b, f), km: mix(a.km, b.km, f) };
  };
  const at = (min) => {
    const here = place(min);
    const heading = bearing(place(min - 1.2), place(min + 1.2));
    const time = new Date(takeoff.getTime() + min * 60000);
    return { ...here, min, time, heading, sun: sunThrough(time, here, heading) };
  };
  const samples = Array.from({ length: Math.floor(duration) + 1 }, (_, m) => at(m));
  return { points, duration, takeoff, at, samples };
}

export const daylight = (altitude) => smoothstep(-6, 3, altitude);

export function sunMinutes(samples) {
  const total = { left: 0, right: 0, day: 0 };
  for (const { sun } of samples) {
    if (sun.up) total.day += 1;
    if (sun.glare) total[sun.side] += 1;
  }
  return total;
}

// The best moment to look for each sight, if a side window can see it at all.
export function findPasses(samples, sights, clearness = () => 1) {
  return sights
    .map((sight) => {
      let best = null;
      for (const s of samples) {
        const km = distanceKm(s, sight);
        if (km > sight.reach || (sight.reach > FAR_SIGHT_KM && s.km < 5)) continue;
        const relative = wrap180(bearing(s, sight) - s.heading);
        const abeam = Math.abs(Math.sin(rad(relative)));
        const down = depressionDeg(s.km, sight.top, km);
        if (abeam < WINDOW_REACH || down > 62 || (sight.top < s.km && down < 1.5)) continue;
        const quality = abeam * (0.35 + 0.65 * (1 - km / sight.reach));
        if (!best || quality > best.quality) best = { sample: s, km, relative, down, quality };
      }
      if (!best) return null;
      const { sample, quality } = best;
      const side = sideOf(best.relative);
      const light = daylight(sample.sun.altitude);
      const worth = mix(sight.glow, sight.worth, light);
      const intoSun = sample.sun.glare && sample.sun.side === side ? 0.75 : 1;
      const haze = sight.reach > FAR_SIGHT_KM ? 0.45 : 1;
      const clear = clearness(sight, sample.min);
      return { sight, side, min: sample.min, km: best.km, relative: best.relative, down: best.down, clear, light, value: worth * quality * intoSun * haze * clear };
    })
    .filter((p) => p && p.value > 0.15)
    .sort((a, b) => a.min - b.min);
}
