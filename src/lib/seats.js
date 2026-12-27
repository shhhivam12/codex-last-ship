import { AIRCRAFT, COLUMNS, WING_DROP, WING_RISE } from '../data/aircraft.js';
import { findPasses, sunMinutes } from './flight.js';

const rad = (d) => (d * Math.PI) / 180;
const VIEW_BY_POSITION = { window: 1, middle: 0.5, aisle: 0.25 };
const SUN_BY_POSITION = { window: 1, middle: 0.8, aisle: 0.55 };

export const PRIORITIES = {
  both: { label: 'Both', view: 0.5, shade: 0.5, rest: 0.06 },
  view: { label: 'Best views', view: 0.9, shade: 0.1, rest: 0 },
  shade: { label: 'No sun', view: 0.12, shade: 0.88, rest: 0.12 },
};

export const columnSide = (column) => (COLUMNS.indexOf(column) < 3 ? 'left' : 'right');
export const columnPosition = (column) => ({ A: 'window', F: 'window', B: 'middle', E: 'middle', C: 'aisle', D: 'aisle' })[column];
export const rowPosition = (aircraft, row) => aircraft.firstRow + (row - 1) * aircraft.pitch;

export function wingZone(aircraft, row) {
  const x = rowPosition(aircraft, row);
  if (x < aircraft.wing.rootFront - 0.4) return 'front';
  return x > aircraft.wing.tipBack - 1 ? 'back' : 'wing';
}

// Follows the line of sight from a window seat down to the wing's height and checks whether it lands on the wing.
export function wingBlocks(aircraft, row, relative, down) {
  if (down <= 0) return false;
  const { wing, halfWidth } = aircraft;
  const forward = Math.cos(rad(relative));
  const outward = Math.abs(Math.sin(rad(relative)));
  const drop = Math.tan(rad(down));
  // Height of the ray equals height of the wing, which rises toward its tip.
  const distance = WING_DROP / (drop + WING_RISE * outward);
  const out = distance * outward;
  const reach = wing.span - halfWidth;
  if (out > reach) return false;
  const x = rowPosition(aircraft, row) + distance * forward;
  const f = out / reach;
  const front = wing.rootFront + (wing.tipFront - wing.rootFront) * f;
  const back = wing.rootBack + (wing.tipBack - wing.rootBack) * f;
  return x > front && x < back;
}

const saturate = (sum) => 1 - Math.exp(-sum / 5);

const NONE = new Set();

// Green, amber and red on the seat map.
export const tierOf = (seat) => (seat.taken ? 'taken' : seat.rank >= 0.62 ? 'great' : seat.rank >= 0.3 ? 'okay' : 'avoid');
export const TIERS = { great: 'Great', okay: 'Okay', avoid: 'Avoid', taken: 'Taken' };

export function rateFlight({ flight, sights, clearness, aircraftId, priority, taken = NONE }) {
  const aircraft = AIRCRAFT[aircraftId];
  const weights = PRIORITIES[priority];
  const passes = findPasses(flight.samples, sights, clearness);
  const sun = sunMinutes(flight.samples);
  const minutes = flight.samples.length;

  const seats = [];
  for (let row = 1; row <= aircraft.rows; row += 1) {
    const zone = wingZone(aircraft, row);
    const seen = { left: 0, right: 0 };
    for (const p of passes) if (!wingBlocks(aircraft, row, p.relative, p.down)) seen[p.side] += p.value;
    const rest = zone === 'front' ? 1 : zone === 'wing' ? 0.6 : 0.3;
    const nearGalley = row <= 2 || row > aircraft.rows - 3 ? 0.03 : 0;
    for (const column of COLUMNS) {
      const side = columnSide(column);
      const position = columnPosition(column);
      const view = saturate(seen[side]) * VIEW_BY_POSITION[position];
      const shade = 1 - (sun[side] / minutes) * SUN_BY_POSITION[position];
      const lean = position === 'window' ? 0.08 : 0;
      const score = weights.view * view + weights.shade * shade + weights.rest * rest + lean - nearGalley;
      const id = `${row}${column}`;
      seats.push({ id, taken: taken.has(id), row, column, side, position, zone, view, shade, score });
    }
  }
  const scores = seats.map((s) => s.score);
  const low = Math.min(...scores);
  const high = Math.max(...scores);
  for (const s of seats) s.rank = high === low ? 1 : (s.score - low) / (high - low);

  const free = seats.some((s) => !s.taken) ? seats.filter((s) => !s.taken) : seats;
  const pick = (test) => free.filter(test).reduce((a, b) => (b.score > a.score + 1e-9 ? b : a), { score: -Infinity });
  const best = pick(() => true);
  const side = best.side;
  return {
    passes,
    sun,
    seats,
    best,
    side,
    front: pick((s) => s.side === side && s.zone === 'front'),
    back: pick((s) => s.side === side && s.zone === 'back'),
  };
}
