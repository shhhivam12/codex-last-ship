import { useEffect, useRef, useState } from 'react';
import { AIRPORTS } from '../data/airports.js';
import { FORECAST_DAYS } from '../lib/clouds.js';
import { addDays, flightsOn, readBooking } from '../lib/find.js';
import { Logo } from './Logo.jsx';

const ROUTES = ['BLR-DEL', 'BLR-BOM', 'DEL-BOM'];
const EXAMPLES = ['6E869', 'QP1140', 'AI2573'];
const cities = (route) => route.split('-').map((c) => AIRPORTS[c].city);

// Runs on an airline's page: collects only flight numbers and a date, then opens SkyWays.
const bookmark = (origin) => `javascript:(()=>{const s=String(getSelection())||document.body.innerText;const n=[...new Set(s.match(/\\b(6E|AI|QP|IX)[\\s-]?\\d{2,4}\\b/gi)||[])].slice(0,8);const d=(s.match(/\\b\\d{1,2}(st|nd|rd|th)?[\\s,]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*([\\s,']+20\\d\\d)?/i)||[''])[0];open('${origin}/?q='+encodeURIComponent(n.join(' ')+' '+d))})()`;

function FlightRow({ flight, onPick, showRoute }) {
  return (
    <li>
      <button type="button" onClick={() => onPick(flight)}>
        <b>{flight.departs}</b>
        <span>{flight.number.replace(/^(..)/, '$1 ')}</span>
        <span className="airline">{showRoute ? cities(flight.route).join(' to ') : flight.airline}</span>
      </button>
    </li>
  );
}

export function Finder({ today, date, setDate, route, setRoute, initialText, onPick }) {
  const [text, setText] = useState(initialText);
  const [choices, setChoices] = useState([]);
  const [problem, setProblem] = useState('');
  const [open, setOpen] = useState(false);
  const link = useRef(null);
  const last = addDays(today, FORECAST_DAYS);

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
    else if (found.numbers.length) setProblem(`${found.numbers[0]} isn’t a nonstop between Bengaluru, Delhi and Mumbai in our timetable. Browse the flights below.`);
    else setProblem('Enter a flight number such as 6E 869.');
    if (!found.matches.length) setOpen(true);
  };

  useEffect(() => { if (initialText) search(initialText); }, []);

  const flip = () => setRoute(route.split('-').reverse().join('-'));
  const isRoute = (r) => route === r || route === r.split('-').reverse().join('-');

  return (
    <main className="finder">
      <Logo />
      <h1>Which side of the plane?</h1>
      <p className="lead">Enter your flight. See it in 3D, then sit where the view is and the sun isn’t.</p>

      <form onSubmit={(e) => { e.preventDefault(); search(text); }}>
        <label className="field grow">
          <span>Flight number</span>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="6E 869, or paste your booking" autoComplete="off" autoCapitalize="characters" spellCheck="false" />
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" value={date} min={today} max={last} required onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <button type="submit" className="go">Find my seat</button>
      </form>
      {problem && <p className="problem" role="alert">{problem}</p>}

      {choices.length > 0 && (
        <div className="choices">
          <h2>Which one is yours?</h2>
          <ul className="flights">{choices.map((f) => <FlightRow key={f.route + f.number} flight={f} onPick={(x) => onPick(x, date)} showRoute />)}</ul>
        </div>
      )}

      {!open && choices.length === 0 && (
        <p className="examples">Try {EXAMPLES.map((n) => <button key={n} type="button" onClick={() => { setText(n); search(n); }}>{n.replace(/^(..)/, '$1 ')}</button>)}</p>
      )}

      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>Browse flights</summary>
        <div className="routes" role="group" aria-label="Route">
          {ROUTES.map((r) => <button key={r} type="button" aria-pressed={isRoute(r)} onClick={() => setRoute(r)}>{cities(isRoute(r) ? route : r).join(' to ')}</button>)}
          <button type="button" className="flip" onClick={flip} aria-label="Swap direction" title="Swap direction">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" /></svg>
          </button>
        </div>
        <ul className="flights scroll">{flightsOn(route).map((f) => <FlightRow key={f.number} flight={f} onPick={(x) => onPick(x, date)} />)}</ul>
      </details>

      <details className="bookmark">
        <summary>Booking on an airline site?</summary>
        <p>Drag this to your bookmarks bar. On any booking page, click it and your flight opens here.</p>
        <a ref={link} className="drag" onClick={(e) => e.preventDefault()} draggable="true">SkyWays seat check</a>
      </details>
    </main>
  );
}
