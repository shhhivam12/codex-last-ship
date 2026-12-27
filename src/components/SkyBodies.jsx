import { getMoonIllumination, getMoonPosition } from 'suncalc';
import { useEffect, useMemo, useRef } from 'react';
import { clamp, wrap180 } from '../lib/geo.js';

const REACH = 36; // how far from centre, in percent, something directly abeam sits
const STARS = 70;

// The whole sky squeezed into the strip above the horizon: left of centre is left of the plane.
const across = (relative) => 50 + REACH * Math.sign(relative) * (Math.abs(relative) < 90 ? Math.sin((Math.abs(relative) * Math.PI) / 180) : 1);
const upward = (altitude) => 100 - 78 * Math.sign(altitude) * (Math.min(75, Math.abs(altitude)) / 75) ** 0.7;

export function SkyBodies({ flight, clock, look }) {
  const sun = useRef(null);
  const halo = useRef(null);
  const moon = useRef(null);
  const stars = useRef(null);
  const field = useMemo(() => Array.from({ length: STARS }, (_, i) => ({ x: (i * 61.8034) % 100, y: (i * 37.7) % 92, r: 0.6 + ((i * 7) % 5) * 0.22 })), []);

  useEffect(() => {
    const place = () => {
      const s = flight.at(clock.min);
      const x = across(wrap180(s.sun.relative - look.orbit));
      const y = upward(s.sun.altitude);
      sun.current.style.transform = halo.current.style.transform = '';
      for (const el of [sun.current, halo.current]) { el.style.left = `${x}%`; el.style.top = `${y}%`; }
      const low = clamp(1 - s.sun.altitude / 14, 0, 1);
      sun.current.style.setProperty('--low', low);
      halo.current.style.setProperty('--low', low);
      halo.current.style.opacity = clamp((s.sun.altitude + 7) / 7, 0, 1);
      const dark = clamp((-s.sun.altitude - 3) / 8, 0, 1);
      stars.current.style.opacity = dark;
      const m = getMoonPosition(s.time, s.lat, s.lon);
      moon.current.style.left = `${across(wrap180(m.azimuth - s.heading - look.orbit))}%`;
      moon.current.style.top = `${upward(m.altitude)}%`;
      moon.current.style.opacity = m.altitude > 0 ? 0.2 + 0.8 * dark : 0;
    };
    const lit = getMoonIllumination(flight.at(flight.duration / 2).time);
    moon.current.style.setProperty('--shade', `${(lit.phase < 0.5 ? -1 : 1) * lit.fraction * 100}%`);
    place();
    return clock.subscribe(place);
  }, [flight, clock, look]);

  return (
    <div className="bodies" aria-hidden="true">
      <div ref={halo} className="halo" />
      <div className="bodies-clip">
        <svg ref={stars} className="stars">{field.map((s, i) => <circle key={i} cx={`${s.x}%`} cy={`${s.y}%`} r={s.r} />)}</svg>
        <div ref={moon} className="moon"><i /></div>
        <div ref={sun} className="disc" />
      </div>
    </div>
  );
}
