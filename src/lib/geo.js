const EARTH_KM = 6371;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const mix = (a, b, f) => a + (b - a) * f;
export const smoothstep = (lo, hi, v) => {
  const x = clamp((v - lo) / (hi - lo), 0, 1);
  return x * x * (3 - 2 * x);
};
export const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export function distanceKm(a, b) {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

export function bearing(a, b) {
  const dLon = rad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLon);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export function interpolate(a, b, f) {
  const d = distanceKm(a, b) / EARTH_KM;
  if (d < 1e-9) return { lon: a.lon, lat: a.lat };
  const p = Math.sin((1 - f) * d) / Math.sin(d);
  const q = Math.sin(f * d) / Math.sin(d);
  const x = p * Math.cos(rad(a.lat)) * Math.cos(rad(a.lon)) + q * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon));
  const y = p * Math.cos(rad(a.lat)) * Math.sin(rad(a.lon)) + q * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon));
  const z = p * Math.sin(rad(a.lat)) + q * Math.sin(rad(b.lat));
  return { lon: deg(Math.atan2(y, x)), lat: deg(Math.atan2(z, Math.hypot(x, y))) };
}

// Angle below eye level at which a point on the ground (or a summit) appears, allowing for Earth's curve.
export function depressionDeg(eyeKm, targetKm, km) {
  return deg(Math.atan2(eyeKm - targetKm + (km * km) / (2 * EARTH_KM), km));
}
