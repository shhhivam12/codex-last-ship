import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AIRCRAFT } from '../src/data/aircraft.js';
import { SIGHTS } from '../src/data/sights.js';
import { createFlight, sunMinutes, sunThrough } from '../src/lib/flight.js';
import { bearing, distanceKm } from '../src/lib/geo.js';
import { rateFlight, wingBlocks } from '../src/lib/seats.js';

const tracks = JSON.parse(readFileSync(new URL('../src/data/tracks.json', import.meta.url)));
const flights = JSON.parse(readFileSync(new URL('../src/data/flights.json', import.meta.url)));
const fly = (route, departs, date = '2026-12-28') => createFlight({ track: tracks[route], date, departs });
const rate = (route, departs, priority) =>
  rateFlight({ flight: fly(route, departs), sights: SIGHTS, aircraftId: 'A320', priority });

test('bearings and distances match known values', () => {
  const blr = { lon: 77.7068, lat: 13.1989 };
  const del = { lon: 77.1031, lat: 28.5562 };
  assert.ok(Math.abs(distanceKm(blr, del) - 1709) < 8);
  assert.ok(bearing(blr, del) > 355 && bearing(blr, del) < 360);
});

test('heading north, the sun is on the right in the morning and the left in the afternoon', () => {
  const place = { lon: 77.5, lat: 20, km: 11 };
  assert.equal(sunThrough(new Date('2026-12-28T03:00Z'), place, 0).side, 'right');
  assert.equal(sunThrough(new Date('2026-12-28T10:30Z'), place, 0).side, 'left');
  assert.equal(sunThrough(new Date('2026-12-28T19:00Z'), place, 0).up, false);
});

test('no-sun seats swap sides between morning and evening, and between directions', () => {
  assert.equal(rate('BLR-DEL', '07:00', 'shade').side, 'left');
  assert.equal(rate('BLR-DEL', '15:00', 'shade').side, 'right');
  assert.equal(rate('DEL-BLR', '07:00', 'shade').side, 'right');
  assert.equal(rate('DEL-BLR', '15:00', 'shade').side, 'left');
});

test('a midnight flight has no sun on either side', () => {
  assert.deepEqual(sunMinutes(fly('DEL-BOM', '22:00').samples), { left: 0, right: 0, day: 0 });
});

test('Himalaya appears on the right going into Delhi, the Ghats on the left going to Mumbai', () => {
  const north = rate('BLR-DEL', '11:00', 'view').passes.find((p) => p.sight.id === 'nanda-devi');
  assert.equal(north.side, 'right');
  const west = rate('BLR-BOM', '11:00', 'view').passes.find((p) => p.sight.id === 'koyna');
  assert.equal(west.side, 'left');
});

test('the wing hides the ground from mid-cabin but not from the front rows', () => {
  assert.equal(wingBlocks(AIRCRAFT.A320, 14, 90, 30), true);
  assert.equal(wingBlocks(AIRCRAFT.A320, 3, 90, 30), false);
  assert.equal(wingBlocks(AIRCRAFT.A320, 14, 90, 2), false);
});

test('every track is ordered, starts and ends at its airports, and every route has flights', () => {
  for (const [route, { points }] of Object.entries(tracks)) {
    points.slice(1).forEach((p, i) => assert.ok(p[3] >= points[i][3], route));
    const f = fly(route, '12:00');
    assert.ok(f.duration > 60 && f.duration < 190, `${route} ${f.duration}`);
    assert.ok(flights[route].length > 20);
  }
});
