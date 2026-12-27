import { getTimes } from 'suncalc';
import { TAXI_MIN } from './flight.js';

const IST_MIN = 330;
const MIDDAY = 12 * 60 + 20;
const LATE = 22 * 60 + 30;

const minuteOfDay = (time) => Math.round(time.getTime() / 60000 + IST_MIN) % 1440;
const clockText = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// Departure times that put sunrise, midday, sunset or night around the middle of the flight.
export function lightPresets(points, date) {
  const middle = points[Math.floor(points.length / 2)];
  const half = points.at(-1).min / 2;
  const sun = getTimes(new Date(`${date}T12:00:00+05:30`), middle.lat, middle.lon, 0, IST_MIN);
  const leave = (at) => clockText(Math.round(at - half - TAXI_MIN));
  return {
    sunrise: leave(minuteOfDay(sun.sunrise) + 20),
    midday: leave(MIDDAY),
    sunset: leave(minuteOfDay(sun.sunset) - 12),
    night: leave(LATE),
  };
}

export const PERIODS = [
  { id: 'morning', label: 'Morning', from: 5, to: 12 },
  { id: 'afternoon', label: 'Afternoon', from: 12, to: 17 },
  { id: 'evening', label: 'Evening', from: 17, to: 21 },
  { id: 'night', label: 'Night', from: 21, to: 5 },
];
export const periodOf = (departs) => {
  const hour = Number(departs.slice(0, 2));
  return PERIODS.find((p) => (p.from < p.to ? hour >= p.from && hour < p.to : hour >= p.from || hour < p.to)).id;
};
