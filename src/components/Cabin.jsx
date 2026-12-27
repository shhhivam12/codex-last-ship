import { AIRCRAFT, COLUMNS } from '../data/aircraft.js';
import { mix } from '../lib/geo.js';

const PITCH = 30;
const SEAT = 23;
const NOSE = 92;
const TAIL = 64;
const WING = 58;
const EDGE = 15;
const AISLE = 24;
const BODY = EDGE * 2 + SEAT * 6 + 3 * 4 + AISLE;
const PALE = [221, 230, 238];
const DEEP = [27, 95, 168];

const tint = (rank) => `rgb(${PALE.map((c, i) => Math.round(mix(c, DEEP[i], rank ** 1.4))).join(',')})`;
const across = (i) => EDGE + i * (SEAT + 3) + (i > 2 ? AISLE - 3 : 0);

export function Cabin({ aircraftId, rating, selected, onSelect, upright }) {
  const aircraft = AIRCRAFT[aircraftId];
  const length = NOSE + aircraft.rows * PITCH + TAIL;
  const along = (row) => NOSE + (row - 1) * PITCH;
  const metres = (x) => NOSE + ((x - aircraft.firstRow) / aircraft.pitch) * PITCH + SEAT / 2;
  // u runs from nose to tail, v from the left wall to the right wall.
  const xy = (u, v) => (upright ? [v + WING, u] : [length - u, v + WING]);
  const pts = (...pairs) => pairs.map(([u, v]) => xy(u, v).join(',')).join(' ');
  const at = (u, v) => xy(u, v).join(' ');
  const { wing } = aircraft;
  const width = upright ? BODY + WING * 2 : length;
  const height = upright ? length : BODY + WING * 2;
  const hull = `M${at(0, BODY / 2)} C${at(4, BODY * 0.2)} ${at(34, 0)} ${at(NOSE - 4, 0)} L${at(length - TAIL, 0)} C${at(length - 20, 0)} ${at(length, BODY * 0.2)} ${at(length, BODY * 0.36)} L${at(length, BODY * 0.64)} C${at(length, BODY * 0.8)} ${at(length - 20, BODY)} ${at(length - TAIL, BODY)} L${at(NOSE - 4, BODY)} C${at(34, BODY)} ${at(4, BODY * 0.8)} ${at(0, BODY / 2)}Z`;

  return (
    <svg className={upright ? 'cabin upright' : 'cabin'} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`${aircraft.name} seat map`}>
      <polygon className="cabin-wing" points={pts([metres(wing.rootFront), 2], [metres(wing.rootFront) + 62, -WING], [metres(wing.rootBack) + 28, -WING], [metres(wing.rootBack), 2])} />
      <polygon className="cabin-wing" points={pts([metres(wing.rootFront), BODY - 2], [metres(wing.rootFront) + 62, BODY + WING], [metres(wing.rootBack) + 28, BODY + WING], [metres(wing.rootBack), BODY - 2])} />
      <path className="hull" d={hull} />
      {Array.from({ length: aircraft.rows }, (_, i) => i + 1).filter((r) => r === 1 || r % 5 === 0).map((row) => {
        const [x, y] = xy(along(row) + SEAT / 2, EDGE + SEAT * 3 + 6 + (AISLE - 3) / 2);
        return <text key={row} className="row-number" x={x} y={y}>{row}</text>;
      })}
      {rating.seats.map((s) => {
        const [a, b] = xy(along(s.row), across(COLUMNS.indexOf(s.column)));
        const isBest = s.id === rating.best.id;
        const isOn = s.id === selected.id;
        const x = upright ? a : a - SEAT;
        return (
          <g key={s.id} className={`seat ${isOn ? 'on' : ''} ${isBest ? 'best' : ''}`} onClick={() => onSelect(s)}>
            <rect x={x} y={b} width={SEAT} height={SEAT} rx="6" fill={isOn ? undefined : tint(s.rank)} />
            {(isOn || isBest) && <text x={x + SEAT / 2} y={b + SEAT / 2}>{s.id}</text>}
            <title>{`Seat ${s.id}`}</title>
          </g>
        );
      })}
    </svg>
  );
}
