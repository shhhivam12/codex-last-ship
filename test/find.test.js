import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readBooking } from '../src/lib/find.js';

const today = '2026-12-27';

test('reads a flight number however it is typed', () => {
  for (const text of ['6E869', '6e 869', '6E-869', ' 6E 0869 ']) assert.equal(readBooking(text, today).matches[0]?.number, '6E869', text);
});

test('reads the flight and date out of a pasted booking', () => {
  const b = readBooking('PNR X7K2LM  IndiGo 6E 869  BLR 13:15 to DEL 16:05  Mon, 28 Dec 2026', today);
  assert.equal(b.matches[0].route, 'BLR-DEL');
  assert.equal(b.date, '2026-12-28');
});

test('understands common date styles and rolls past dates into next year', () => {
  assert.equal(readBooking('6E869 on 02/01/2027', today).date, '2027-01-02');
  assert.equal(readBooking('6E869 Jan 3', today).date, '2027-01-03');
  assert.equal(readBooking('6E869 31st December', today).date, '2026-12-31');
  assert.equal(readBooking('6E869', today).date, null);
});

test('reports numbers it does not cover without inventing a flight', () => {
  const b = readBooking('6E9999', today);
  assert.deepEqual(b.numbers, ['6E9999']);
  assert.equal(b.matches.length, 0);
});
