import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SIGHTS } from '../src/data/sights.js';
import { lightPresets, periodOf } from '../src/lib/daytime.js';
import { createFlight } from '../src/lib/flight.js';
import { rateFlight, tierOf } from '../src/lib/seats.js';

const tracks = JSON.parse(readFileSync(new URL('../src/data/tracks.json', import.meta.url)));
const date = '2026-12-28';

test('time-of-day previews really put the sun where they say, on every route', () => {
  for (const [route, track] of Object.entries(tracks)) {
    const presets = lightPresets(track.points.map(([lon, lat, km, min]) => ({ lon, lat, km, min })), date);
    const height = (id, f) => { const x = createFlight({ track, date, departs: presets[id] }); return x.at(x.duration * f).sun.altitude; };
    assert.ok(height('sunrise', 0) < 0 && height('sunrise', 1) > 5, `${route} sunrise`);
    assert.ok(height('midday', 0.5) > 35, `${route} midday`);
    assert.ok(height('sunset', 0) > 5 && height('sunset', 1) < 0, `${route} sunset`);
    assert.ok(height('night', 0.5) < -30, `${route} night`);
  }
});

test('departures fall into the right part of the day', () => {
  assert.deepEqual(['05:00', '11:59', '12:00', '18:05', '21:00', '00:15'].map(periodOf), ['morning', 'morning', 'afternoon', 'evening', 'night', 'night']);
});

test('taken seats are skipped and the next best is offered', () => {
  const flight = createFlight({ track: tracks['BLR-DEL'], date, departs: '13:15' });
  const rate = (taken) => rateFlight({ flight, sights: SIGHTS, aircraftId: 'A320', priority: 'both', taken });
  const first = rate(new Set()).best;
  const second = rate(new Set([first.id]));
  assert.notEqual(second.best.id, first.id);
  assert.equal(tierOf(second.seats.find((s) => s.id === first.id)), 'taken');
  assert.equal(tierOf(first), 'great');
});
