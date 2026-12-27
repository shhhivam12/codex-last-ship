import * as maplibregl from 'maplibre-gl';
import { useEffect, useId, useRef } from 'react';
import { AIRCRAFT, WING_DROP, WING_RISE } from '../data/aircraft.js';
import { cloudAt } from '../lib/clouds.js';
import { cloudDeck } from '../lib/cloudTexture.js';
import { daylight } from '../lib/flight.js';
import { wrap180 } from '../lib/geo.js';
import { createLighting, createStyle } from '../lib/mapStyle.js';
import { rowPosition } from '../lib/seats.js';

const LOOK_DOWN = 16;
const FIELD = 52;
const SHAPE = 0.72; // width over height of the pane
const rad = (d) => (d * Math.PI) / 180;
const spread = Math.tan(rad(FIELD / 2));

// Where a direction lands on the pane, in percent, for an eye looking straight out and slightly down.
const toPane = (right, out, up) => {
  const depth = out * Math.cos(rad(LOOK_DOWN)) - up * Math.sin(rad(LOOK_DOWN));
  const rise = up * Math.cos(rad(LOOK_DOWN)) + out * Math.sin(rad(LOOK_DOWN));
  if (depth <= 0.02) return null;
  return [50 + (50 * right) / (depth * spread * SHAPE), 50 - (50 * rise) / (depth * spread)];
};

function wingOutline(aircraft, row, side) {
  const { wing, halfWidth } = aircraft;
  const eye = rowPosition(aircraft, row);
  const away = side === 'left' ? 1 : -1;
  const root = 0.9;
  const reach = wing.span - halfWidth;
  const corner = (x, out) => toPane((x - eye) * away, out, -WING_DROP + out * WING_RISE);
  const chord = (f) => [corner(wing.rootFront + (wing.rootBack - wing.rootFront) * f, root), corner(wing.tipFront + (wing.tipBack - wing.tipFront) * f, reach)];
  const [rootFront, tipFront] = chord(0);
  const [rootBack, tipBack] = chord(1);
  const lines = [chord(0.14), chord(0.72)];
  if (![rootFront, tipFront, rootBack, tipBack, ...lines.flat()].every(Boolean)) return null;
  const join = (points) => points.map((c) => c.map((n) => n.toFixed(1)).join(',')).join(' ');
  const tall = toPane((wing.tipBack + 0.6 - eye) * away, reach + 0.4, -WING_DROP + reach * WING_RISE + 2.3);
  return { surface: join([rootFront, tipFront, tipBack, rootBack]), slat: join(lines[0]), flap: join(lines[1]), tip: join([tipFront, tall, tipBack]) };
}

export function WindowView({ side, flight, clock, clouds, seat, aircraftId, best, status }) {
  const box = useRef(null);
  const glow = useRef(null);
  const wash = useRef(null);
  const deck = useRef(null);
  const veil = useRef(null);
  const shadeId = useId();
  const cloudsNow = useRef(clouds);
  cloudsNow.current = clouds;

  useEffect(() => {
    const map = new maplibregl.Map({
      container: box.current,
      style: createStyle(1),
      center: [flight.points[0].lon, flight.points[0].lat],
      zoom: 9,
      maxPitch: 85,
      interactive: false,
      attributionControl: false,
      pixelRatio: Math.min(window.devicePixelRatio, 1.5),
      centerClampedToGround: false,
    });
    let relight = null;
    let drawn = -1;
    deck.current.style.backgroundImage = `url(${cloudDeck()})`;
    const place = (min) => {
      const s = flight.at(min);
      const facing = s.heading + (side === 'left' ? -90 : 90);
      if (relight && Math.abs(min - drawn) > 0.02) {
        drawn = min;
        relight(s.sun.altitude);
        map.jumpTo(map.calculateCameraOptionsFromCameraLngLatAltRotation([s.lon, s.lat], s.km * 1000 + 450, facing, 90 - LOOK_DOWN));
      }
      const across = rad(wrap180(s.sun.azimuth - facing));
      const height = rad(s.sun.altitude);
      const spot = s.sun.up ? toPane(Math.sin(across) * Math.cos(height), Math.cos(across) * Math.cos(height), Math.sin(height)) : null;
      glow.current.style.opacity = spot ? 1 : 0;
      if (spot) { glow.current.style.left = `${spot[0]}%`; glow.current.style.top = `${spot[1]}%`; }
      wash.current.style.opacity = s.sun.side === side ? s.sun.strength * 0.75 : 0;

      const cover = cloudAt(cloudsNow.current, min);
      const below = Math.max(s.km > 2.4 ? cover.low : 0, s.km > 6 ? cover.mid * 0.9 : 0);
      const inside = (s.km <= 2.4 ? cover.low : 0) * 0.5;
      const light = 0.25 + 0.75 * daylight(s.sun.altitude);
      deck.current.style.opacity = Math.min(0.96, below * 1.05);
      box.current.parentElement.style.setProperty('--light', light);
      deck.current.style.backgroundPosition = `${(side === 'left' ? -1 : 1) * min * 42}px 0px`;
      veil.current.style.opacity = Math.max(inside, cover.high * 0.18) * light;
    };
    map.on('load', () => { relight = createLighting(map); drawn = -1; place(clock.min); });
    const stop = clock.subscribe(place);
    return () => { stop(); map.remove(); };
  }, [flight, side, clock]);

  const wing = seat && wingOutline(AIRCRAFT[aircraftId], seat.row, side);

  return (
    <figure className={`porthole ${side} ${best ? 'best' : ''}`}>
      <div className="frame">
        <div className="pane">
          <div ref={box} className="pane-map" />
          <div className="deck-clip"><div ref={deck} className="deck" /></div>
          <div ref={veil} className="veil" />
          {wing && (
            <svg className="wing" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3f6f9" /><stop offset="1" stopColor="#a9b8c6" /></linearGradient></defs>
              <polygon points={wing.surface} fill={`url(#${shadeId})`} />
              <polyline points={wing.slat} />
              <polyline points={wing.flap} />
              <polygon className="wing-tip" points={wing.tip} />
            </svg>
          )}
          <div ref={glow} className="sun" />
          <div ref={wash} className="wash" />
        </div>
      </div>
      <figcaption><b>{side === 'left' ? 'Left' : 'Right'}</b><span>{status}</span></figcaption>
    </figure>
  );
}
