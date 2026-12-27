import { clamp, mix } from './geo.js';

const STOPS = [
  { at: -12, top: [10, 18, 44], low: [34, 48, 88] },
  { at: -4, top: [34, 48, 96], low: [214, 124, 92] },
  { at: 3, top: [52, 98, 160], low: [250, 190, 128] },
  { at: 14, top: [36, 104, 178], low: [190, 220, 240] },
  { at: 90, top: [24, 92, 170], low: [186, 218, 242] },
];
const css = (c) => `rgb(${c.map(Math.round).join(',')})`;

export function skyColours(altitude) {
  const a = clamp(altitude, STOPS[0].at, 89);
  const i = STOPS.findIndex((s) => s.at > a);
  const from = STOPS[i - 1];
  const to = STOPS[i];
  const f = (a - from.at) / (to.at - from.at);
  const blend = (key) => css(from[key].map((v, n) => mix(v, to[key][n], f)));
  return { top: blend('top'), low: blend('low') };
}
