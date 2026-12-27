import { AIRCRAFT, COLUMNS } from '../data/aircraft.js';
import { TIERS, tierOf } from '../lib/seats.js';

const PITCH = 32;
const SEAT = 26;
const NOSE = 104;
const TAIL = 58;
const EDGE = 13;
const GAP = 3;
const AISLE = 26;
const BODY = EDGE * 2 + SEAT * 6 + GAP * 4 + AISLE;

const across = (i) => EDGE + i * (SEAT + GAP) + (i > 2 ? AISLE - GAP : 0);

export function Cabin({ aircraftId, rating, selected, onSelect, upright }) {
  const aircraft = AIRCRAFT[aircraftId];
  const WING = upright ? 14 : 52;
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
  const sweep = WING * 1.1;
  const hull = `M${at(0, BODY / 2)} C${at(4, BODY * 0.2)} ${at(34, 0)} ${at(NOSE - 14, 0)} L${at(length - TAIL, 0)} C${at(length - 20, 0)} ${at(length, BODY * 0.2)} ${at(length, BODY * 0.36)} L${at(length, BODY * 0.64)} C${at(length, BODY * 0.8)} ${at(length - 20, BODY)} ${at(length - TAIL, BODY)} L${at(NOSE - 14, BODY)} C${at(34, BODY)} ${at(4, BODY * 0.8)} ${at(0, BODY / 2)}Z`;
  const press = (seat) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(seat); } };

  return (
    <svg className={upright ? 'cabin upright' : 'cabin'} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`${aircraft.name} seat map`}>
      <polygon className="cabin-wing" points={pts([metres(wing.rootFront), 2], [metres(wing.rootFront) + sweep, -WING], [metres(wing.rootBack) + sweep * 0.5, -WING], [metres(wing.rootBack), 2])} />
      <polygon className="cabin-wing" points={pts([metres(wing.rootFront), BODY - 2], [metres(wing.rootFront) + sweep, BODY + WING], [metres(wing.rootBack) + sweep * 0.5, BODY + WING], [metres(wing.rootBack), BODY - 2])} />
      <path className="hull" d={hull} />
      {COLUMNS.map((c, i) => {
        const [x, y] = xy(NOSE - 16, across(i) + SEAT / 2);
        return <text key={c} className="row-number" x={x} y={y}>{c}</text>;
      })}
      {Array.from({ length: aircraft.rows }, (_, i) => i + 1).map((row) => {
        const [x, y] = xy(along(row) + SEAT / 2, across(2) + SEAT + AISLE / 2);
        return <text key={row} className="row-number" x={x} y={y}>{row}</text>;
      })}
      {rating.seats.map((s) => {
        const [a, y] = xy(along(s.row), across(COLUMNS.indexOf(s.column)));
        const x = upright ? a : a - SEAT;
        const tier = tierOf(s);
        const isOn = s.id === selected.id;
        const isBest = s.id === rating.best.id;
        return (
          <g key={s.id} className={`seat ${tier} ${isOn ? 'on' : ''}`} onClick={() => onSelect(s)} onKeyDown={press(s)} tabIndex={isOn ? 0 : -1} role="button" aria-label={`Seat ${s.id}, ${TIERS[tier]}`}>
            <rect className="hit" x={x - 3} y={y - 3} width={SEAT + 6} height={SEAT + 6} />
            <rect className="cushion" x={x} y={y} width={SEAT} height={SEAT} rx="6" />
            {upright
              ? <rect className="back" x={x + 4} y={y + SEAT - 6} width={SEAT - 8} height="3" rx="1.5" />
              : <rect className="back" x={x + 3} y={y + 4} width="3" height={SEAT - 8} rx="1.5" />}
            {tier === 'taken' && <path className="cross" d={`M${x + 8} ${y + 8}l${SEAT - 16} ${SEAT - 16}M${x + SEAT - 8} ${y + 8}l${16 - SEAT} ${SEAT - 16}`} />}
            {isBest && !isOn && <path className="star" transform={`translate(${x + SEAT / 2 + (upright ? 0 : 1)} ${y + SEAT / 2 - (upright ? 1 : 0)}) scale(.62)`} d="M0-10 2.900-3.500 10-2.800 4.700 2 6.200 9 0 5.400-6.200 9-4.700 2-10-2.800-2.900-3.500z" />}
            {isOn && <text x={x + SEAT / 2} y={y + SEAT / 2}>{s.id}</text>}
            <title>{`${s.id}: ${TIERS[tier]}`}</title>
          </g>
        );
      })}
    </svg>
  );
}
