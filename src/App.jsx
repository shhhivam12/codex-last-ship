import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Cabin } from './components/Cabin.jsx';
import { Finder } from './components/Finder.jsx';
import { Icon } from './components/Icons.jsx';
import { Logo } from './components/Logo.jsx';
import { SkyBodies } from './components/SkyBodies.jsx';
import { SkyMap } from './components/SkyMap.jsx';
import { Timeline } from './components/Timeline.jsx';
import { WindowView } from './components/WindowView.jsx';
import { AIRCRAFT, AIRLINES } from './data/aircraft.js';
import { AIRPORTS } from './data/airports.js';
import { SIGHTS } from './data/sights.js';
import tracks from './data/tracks.json';
import { createClock, useMinute } from './lib/clock.js';
import { fetchClouds } from './lib/clouds.js';
import { lightPresets } from './lib/daytime.js';
import { addDays, findFlight, isoDay } from './lib/find.js';
import { createFlight } from './lib/flight.js';
import { PATHS, othersThan, reverse } from './lib/paths.js';
import { PRIORITIES, TIERS, rateFlight, tierOf, wingBlocks } from './lib/seats.js';
import { duration, longDate, reasons } from './lib/words.js';

const RIDE_SECONDS = 110;
const PANEL_WIDTH = 460;
const PLACES = { front: 'ahead of the wing', wing: 'over the wing', back: 'behind the wing' };
const today = isoDay(new Date());
const clock = createClock();
const look = { orbit: 0 };
const LIGHTS = { sunrise: 'Sunrise', midday: 'Midday', sunset: 'Sunset', night: 'Night' };

const narrow = window.matchMedia('(max-width: 860px)');
const useNarrow = () => useSyncExternalStore((fn) => { narrow.addEventListener('change', fn); return () => narrow.removeEventListener('change', fn); }, () => narrow.matches);

function readAddress() {
  const params = new URLSearchParams(window.location.search);
  const date = params.get('d');
  const picked = params.get('f') && findFlight(params.get('f'), params.get('r'));
  const valid = date && date >= today && date <= addDays(today, 14);
  return { picked: picked || null, date: valid ? date : addDays(today, 1), text: params.get('q') ?? '' };
}

function windowStatus(state, side, light) {
  if (!state.sun.up) return light ? 'After sunset' : 'Dark outside';
  if (state.sun.side !== side) return 'In the shade';
  return state.sun.glare ? 'Direct sun' : 'Soft light';
}

function TimeOfDay({ booked, presets, light, setLight }) {
  const options = [['booked', booked, 'Your flight'], ...Object.entries(LIGHTS).map(([id, label]) => [id, presets[id], label])];
  return (
    <div className="lights" role="group" aria-label="See this route at another time of day">
      {options.map(([id, time, label]) => (
        <button key={id} type="button" aria-pressed={light === id} onClick={() => setLight(id)}><Icon name={id} />{label}<small>{time}</small></button>
      ))}
    </div>
  );
}

function Ride({ picked, date, flight, rating, clouds, cloudsFailed, priority, setPriority, aircraftId, setAircraftId, presets, light, setLight, taken, setTaken, onLeave }) {
  const isNarrow = useNarrow();
  const minute = useMinute(clock);
  const [chosen, setChosen] = useState(null);
  const [big, setBig] = useState(null);
  const [marking, setMarking] = useState(false);
  const selected = (chosen && !taken.has(chosen) && rating.seats.find((s) => s.id === chosen)) || rating.best;
  const state = useMemo(() => flight.at(minute), [flight, minute]);
  const [from, to] = picked.route.split('-').map((c) => AIRPORTS[c].city);
  const facts = useMemo(() => reasons({ flight, rating, clouds: clouds?.path, cloudsFailed }), [flight, rating, clouds, cloudsFailed]);
  const visible = rating.passes.filter((p) => p.side === selected.side && !wingBlocks(AIRCRAFT[aircraftId], selected.row, p.relative, p.down));
  const seatFor = (side) => (selected.side === side ? selected : rating.seats.find((s) => s.row === selected.row && s.column === (side === 'left' ? 'A' : 'F')));

  useEffect(() => setChosen(null), [priority, aircraftId, flight]);

  const press = (seat) => {
    if (!marking) { if (!seat.taken) setChosen(seat.id); return; }
    const next = new Set(taken);
    if (!next.delete(seat.id)) next.add(seat.id);
    setTaken(next);
  };
  const tier = tierOf(selected);

  return (
    <>
      <div className={big ? 'stage zoomed' : 'stage'}>
        <SkyBodies {...{ flight, clock, look }} />
        <header>
          <Logo onClick={onLeave} />
          <p className="which"><b>{picked.number.replace(/^(..)/, '$1 ')}</b> {from} to {to}, {light === 'booked' ? `${longDate(date)}, ${picked.departs}` : `if it left at ${presets[light]}`}</p>
          <button type="button" className="change" onClick={onLeave}>Change<span> flight</span></button>
        </header>
        <div className="verdict" aria-live="polite">
          <h1>Sit on the {rating.side}</h1>
          <div className="priority" role="group" aria-label="What matters most">
            {Object.entries(PRIORITIES).map(([id, p]) => <button key={id} type="button" aria-pressed={priority === id} onClick={() => setPriority(id)}>{p.label}</button>)}
          </div>
        </div>
        <div className="portholes">
          {['left', 'right'].map((side) => (
            <WindowView key={side} {...{ side, flight, clock, aircraftId }} clouds={clouds?.path} seat={seatFor(side)} best={rating.side === side} status={windowStatus(state, side, state.sun.altitude > -6)} big={big === side} onToggle={() => setBig(big === side ? null : side)} />
          ))}
        </div>
      </div>
      <Timeline {...{ flight, clock, from, to }} passes={rating.passes}><TimeOfDay booked={picked.departs} {...{ presets, light, setLight }} /></Timeline>

      <section className="seats">
        <div className="seats-head">
          <h2>Choose your seat</h2>
          <div className="legend">
            {Object.entries(TIERS).map(([id, label]) => <span key={id}><i className={id} />{label}</span>)}
          </div>
          <button type="button" className="mark" aria-pressed={marking} onClick={() => setMarking(!marking)}>{marking ? 'Done marking' : 'Mark taken seats'}</button>
        </div>
        {marking && <p className="hint">Airlines don’t share which seats are taken. Copy the taken seats from your airline’s map by tapping them here, and SkyWays picks the best one left.</p>}
        <Cabin {...{ aircraftId, rating, selected }} upright={isNarrow} onSelect={press} />
        <div className={`seat-card ${tier}`} aria-live="polite">
          <b>{selected.id}</b>
          <p><strong>{selected.id === rating.best.id ? 'Best seat for you' : `${TIERS[tier]} seat`}</strong><span>{selected.side === 'left' ? 'Left' : 'Right'} {selected.position}, {PLACES[selected.zone]}. {rating.sun[selected.side] ? `${duration(rating.sun[selected.side])} of sun` : 'No direct sun'}{selected.position === 'window' && `, ${visible.length} of ${rating.passes.length} sights`}.</span></p>
          <div className="picks">
            {[['Front', rating.front], ['Back', rating.back]].map(([label, s]) => s.id && (
              <button key={label} type="button" aria-pressed={selected.id === s.id} onClick={() => setChosen(s.id)}>{label} <b>{s.id}</b></button>
            ))}
            <button type="button" className="look" onClick={() => { setBig(selected.side); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>See the view</button>
          </div>
        </div>
        <div className="cabin-foot">
          <div className="plane-type" role="group" aria-label="Aircraft type">
            {Object.entries(AIRCRAFT).map(([id, a]) => <button key={id} type="button" aria-pressed={aircraftId === id} onClick={() => setAircraftId(id)}>{a.name}</button>)}
          </div>
          <p>Timetables don’t name the aircraft. Match this to your booking.</p>
        </div>
      </section>

      <section className="why" aria-label="Why this side">
        {facts.map((f) => <div key={f.key}><h3>{f.title}</h3><p>{f.text}</p></div>)}
      </section>

      <footer>
        <p>Path flown by {tracks[picked.route].callsign} on {longDate(tracks[picked.route].capturedOn)}, {tracks[picked.route].landingFrom && `with the final approach from ${tracks[picked.route].landingFrom}, `}recorded by <a href="https://opensky-network.org">OpenSky Network</a>. Your flight may be routed differently. Timetable for 28 Dec 2026 from <a href="https://www.ixigo.com/flight-schedule">ixigo</a>, so times can differ on other dates. Cloud forecast by <a href="https://open-meteo.com">Open-Meteo</a>. Imagery from Esri, Maxar and Earthstar Geographics, night lights from NASA, terrain from Mapzen. Seat positions are typical, so check your airline’s seat map.</p>
      </footer>
    </>
  );
}

export function App() {
  const address = useMemo(readAddress, []);
  const [picked, setPicked] = useState(address.picked);
  const [date, setDate] = useState(address.date);
  const [route, setRoute] = useState(address.picked?.route ?? 'BLR-DEL');
  const [linkText, setLinkText] = useState(address.text);
  const [priority, setPriority] = useState('both');
  const [aircraftId, setAircraftId] = useState(address.picked ? AIRLINES[address.picked.number.slice(0, 2)].aircraft : 'A320');
  const [light, setLight] = useState('booked');
  const [taken, setTaken] = useState(() => new Set());
  const [sky, setSky] = useState({ clouds: null, failed: false });

  const current = picked?.route ?? route;
  const presets = useMemo(() => lightPresets(PATHS[current], date), [current, date]);
  const departs = light === 'booked' ? picked?.departs ?? '09:00' : presets[light];
  const flight = useMemo(() => createFlight({ track: tracks[current], date, departs }), [current, date, departs]);
  const rating = useMemo(
    () => picked && rateFlight({ flight, sights: SIGHTS, clearness: sky.clouds?.clearness, aircraftId, priority, taken }),
    [picked, flight, sky, aircraftId, priority, taken],
  );

  useEffect(() => {
    if (!picked) return undefined;
    clock.load(PATHS[picked.route].at(-1).min, RIDE_SECONDS);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = setTimeout(() => !calm && clock.play(), 2800);
    return () => { clearTimeout(start); clock.pause(); };
  }, [picked]);

  useEffect(() => {
    if (!picked) return undefined;
    const stop = new AbortController();
    fetchClouds(flight, SIGHTS, stop.signal)
      .then((clouds) => setSky({ clouds, failed: false }))
      .catch((error) => { if (error.name !== 'AbortError') setSky({ clouds: null, failed: true }); });
    return () => stop.abort();
  }, [picked, flight]);

  const reset = () => {
    setSky({ clouds: null, failed: false });
    setLight('booked');
    setTaken(new Set());
  };

  const pick = useCallback((f, day) => {
    reset();
    setDate(day);
    setRoute(f.route);
    setAircraftId(AIRLINES[f.number.slice(0, 2)].aircraft);
    setPicked(f);
    setLinkText(''); // a booking link opens its flight once, so "Change flight" stays on the finder
    window.scrollTo(0, 0);
    window.history.pushState(null, '', `/?f=${f.number}&r=${f.route}&d=${day}`);
  }, []);
  const leave = useCallback(() => {
    reset();
    setPicked(null);
    window.scrollTo(0, 0);
    window.history.pushState(null, '', '/');
  }, []);

  useEffect(() => {
    const back = () => {
      const next = readAddress();
      reset();
      setPicked(next.picked);
      setDate(next.date);
      if (next.picked) setRoute(next.picked.route);
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  return (
    <div className={picked ? 'app riding' : 'app'}>
      <SkyMap
        route={current}
        {...{ flight, clock, look }}
        rideKey={picked && `${picked.number} ${picked.route}`}
        clouds={sky.clouds?.path}
        passes={rating?.passes}
        panelWidth={PANEL_WIDTH}
        onRoute={(pair) => { if (othersThan(route).includes(pair)) setRoute(pair); }}
        onCity={(code) => { const [from, to] = route.split('-'); setRoute(code === from || code === to ? reverse(route) : `${from}-${code}`); }}
      />
      {picked
        ? <Ride {...{ picked, date, flight, rating, priority, setPriority, aircraftId, setAircraftId, presets, light, setLight, taken, setTaken }} clouds={sky.clouds} cloudsFailed={sky.failed} onLeave={leave} />
        : <Finder {...{ today, date, setDate, route, setRoute }} initialText={linkText} onPick={pick} />}
    </div>
  );
}
