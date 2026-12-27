import { useEffect, useMemo, useRef, useState } from 'react';
import { AIRPORTS } from '../data/airports.js';
import { SIGHTS } from '../data/sights.js';
import tracks from '../data/tracks.json';
import { FORECAST_DAYS } from '../lib/clouds.js';
import { PERIODS, periodOf } from '../lib/daytime.js';
import { addDays, flightsOn, readBooking } from '../lib/find.js';
import { createFlight } from '../lib/flight.js';
import { reverse } from '../lib/paths.js';
import { rateFlight } from '../lib/seats.js';
import { Icon } from './Icons.jsx';
import { Logo } from './Logo.jsx';

const CODES = Object.keys(AIRPORTS);
const PERIOD_ICONS = { morning: 'sunrise', afternoon: 'midday', evening: 'sunset', night: 'night' };
const cities = (route) => route.split('-').map((c) => AIRPORTS[c].city);
const spaced = (number) => number.replace(/^(..)/, '$1 ');

// Runs on an airline's page: collects only flight numbers and a date, then opens SkyWays.
const bookmark = (origin) => `javascript:(()=>{const s=String(getSelection())||document.body.innerText;const n=[...new Set(s.match(/\\b(6E|AI|QP|IX)[\\s-]?\\d{2,4}\\b/gi)||[])].slice(0,8);const d=(s.match(/\\b\\d{1,2}(st|nd|rd|th)?[\\s,]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*([\\s,']+20\\d\\d)?/i)||[''])[0];open('${origin}/?q='+encodeURIComponent(n.join(' ')+' '+d))})()`;

const sideFor = (f, date) =>
  rateFlight({ flight: createFlight({ track: tracks[f.route], date, departs: f.departs }), sights: SIGHTS, aircraftId: 'A320', priority: 'both' }).side;

function FlightRow({ flight, date, onPick, showRoute }) {
  const side = useMemo(() => sideFor(flight, date), [flight, date]);
  return (
    <li>
      <button type="button" onClick={() => onPick(flight)}>
        <b>{flight.departs}</b>
        <span className="number">{spaced(flight.number)}<small>{showRoute ? cities(flight.route).join(' to ') : flight.airline}</small></span>
        <span className={`side-hint ${side}`}><i />Sit {side}</span>
      </button>
    </li>
  );
}

function CityRow({ label, value, blocked, onChoose }) {
  return (
    <div className="city-row" role="group" aria-label={label}>
      <span>{label}</span>
      {CODES.map((code) => (
        <button key={code} type="button" aria-pressed={value === code} className={blocked === code ? 'elsewhere' : ''} onClick={() => onChoose(code)}>{AIRPORTS[code].city}</button>
      ))}
    </div>
  );
}

export function Finder({ today, date, setDate, route, setRoute, initialText, onPick }) {
  const [text, setText] = useState(initialText);
  const [choices, setChoices] = useState([]);
  const [problem, setProblem] = useState('');
  const [period, setPeriod] = useState('morning');
  const link = useRef(null);
  const last = addDays(today, FORECAST_DAYS);
  const [from, to] = route.split('-');
  const flights = useMemo(() => flightsOn(route), [route]);

  // React refuses script links, so the bookmark address is set directly.
  useEffect(() => { link.current?.setAttribute('href', bookmark(window.location.origin)); }, []);

  const search = (value) => {
    const found = readBooking(value, today);
    let day = date;
    setChoices([]);
    setProblem('');
    if (found.date) {
      if (found.date < today || found.date > last) {
        setProblem('That date is outside the next two weeks, so there is no sky forecast for it yet. Pick a closer date.');
        return;
      }
      day = found.date;
      setDate(day);
    }
    if (found.matches.length === 1) onPick(found.matches[0], day);
    else if (found.matches.length) setChoices(found.matches);
    else if (found.numbers.length) setProblem(`${found.numbers[0]} isn’t a nonstop between Bengaluru, Delhi and Mumbai in our timetable. Pick a route below instead.`);
    else setProblem('Enter a flight number such as 6E 869, or pick a route below.');
  };

  useEffect(() => { if (initialText) search(initialText); }, []);

  // Choosing the city at the other end swaps the direction.
  const leaveFrom = (code) => setRoute(code === to ? reverse(route) : `${code}-${to}`);
  const flyTo = (code) => setRoute(code === from ? reverse(route) : `${from}-${code}`);

  return (
    <main className="finder">
      <Logo />
      <h1>Which side of the plane?</h1>
      <p className="lead">See your flight in 3D, then sit where the view is and the sun isn’t.</p>

      <form onSubmit={(e) => { e.preventDefault(); search(text); }}>
        <label className="field">
          <span>Know your flight?</span>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="6E 869 or paste booking" autoComplete="off" autoCapitalize="characters" spellCheck="false" enterKeyHint="go" />
        </label>
        <button type="submit" className="go">Go</button>
      </form>
      {problem && <p className="problem" role="alert">{problem}</p>}

      {choices.length > 0 && (
        <div className="choices">
          <h2>Which one is yours?</h2>
          <ul className="flights">{choices.map((f) => <FlightRow key={f.route + f.number} flight={f} date={date} onPick={(x) => onPick(x, date)} showRoute />)}</ul>
        </div>
      )}

      <section className="picker" aria-label="Pick a route">
        <h2>Or pick a route</h2>
        <div className="cities">
          <div>
            <CityRow label="From" value={from} blocked={to} onChoose={leaveFrom} />
            <CityRow label="To" value={to} blocked={from} onChoose={flyTo} />
          </div>
          <button type="button" className="flip" onClick={() => setRoute(reverse(route))} aria-label="Swap direction" title="Swap direction"><Icon name="swap" /></button>
        </div>
        <label className="date"><span>Date</span><input type="date" value={date} min={today} max={last} required onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        <div className="periods" role="group" aria-label="Time of day">
          {PERIODS.map((p) => (
            <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}><Icon name={PERIOD_ICONS[p.id]} />{p.label}</button>
          ))}
        </div>
        <ul className="flights">
          {flights.filter((f) => periodOf(f.departs) === period).map((f) => <FlightRow key={f.route + f.number} flight={f} date={date} onPick={(x) => onPick(x, date)} />)}
        </ul>
      </section>

      <details className="bookmark">
        <summary>Booking on an airline site?</summary>
        <p>On a computer, drag this to your bookmarks bar. On any booking page, click it and your flight opens here.</p>
        <a ref={link} className="drag" onClick={(e) => e.preventDefault()} draggable="true">SkyWays seat check</a>
      </details>
    </main>
  );
}
