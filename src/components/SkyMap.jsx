import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { AIRPORTS } from '../data/airports.js';
import { clamp, mix } from '../lib/geo.js';
import { createLighting, createStyle } from '../lib/mapStyle.js';
import { PAIRS, PATHS, othersThan } from '../lib/paths.js';
import { HEIGHT_SCALE, createSkyLayer } from '../lib/scene.js';
import { watchVisible } from '../lib/visible.js';

const CHASE = { behindKm: 44, aboveKm: 10.5, aheadKm: 40, lookDown: 9 };
const MAP_RIDE_SECONDS = 36;
const TAP_REACH = 26;
const HOME = { center: [76.1, 20.6], bearing: -10, pitch: 38, spanKm: 2350 };
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const project = (from, headingDeg, km) => {
  const h = (headingDeg * Math.PI) / 180;
  const lat = from.lat + (km * Math.cos(h)) / 111.2;
  return { lat, lon: from.lon + (km * Math.sin(h)) / (111.2 * Math.cos((from.lat * Math.PI) / 180)) };
};

export function SkyMap({ route, flight, rideKey, clock, look, clouds, passes, panelWidth, onRoute, onCity }) {
  const box = useRef(null);
  const view = useRef(null);
  const riding = Boolean(rideKey);
  const now = useRef({});
  now.current = { flight, onRoute, onCity };

  useEffect(() => {
    const map = new maplibregl.Map({
      container: box.current,
      style: createStyle(2),
      center: HOME.center,
      zoom: 4,
      pitch: HOME.pitch,
      bearing: HOME.bearing,
      maxPitch: 89,
      interactive: false,
      attributionControl: false,
      pixelRatio: Math.min(window.devicePixelRatio, 2),
      canvasContextAttributes: { antialias: true },
    });
    const layer = createSkyLayer();
    view.current = { map, layer, ready: false, queue: [], visible: watchVisible(box.current) };
    map.on('load', () => {
      map.addLayer(layer);
      view.current.relight = createLighting(map);
      view.current.ready = true;
      view.current.queue.splice(0).forEach((fn) => fn());
    });
    return () => { view.current.visible.stop(); map.remove(); };
  }, []);

  const whenReady = (fn) => {
    const v = view.current;
    if (v.ready) fn();
    else v.queue.push(fn);
  };

  useEffect(() => {
    whenReady(() => {
      view.current.layer.setRoutes(PATHS[route], riding ? [] : othersThan(route).map((r) => PATHS[r]), riding);
      view.current.layer.showPlane(true);
    });
  }, [route, riding]);

  // Before a flight is chosen: all three routes, with a plane flying the selected one.
  useEffect(() => {
    if (riding) return undefined;
    const { map } = view.current;
    const frameHome = () => {
      const height = box.current.clientHeight;
      const wide = window.innerWidth > 860;
      map.jumpTo({
        center: HOME.center, bearing: HOME.bearing, pitch: HOME.pitch,
        zoom: Math.log2((height * 40075 * Math.cos((HOME.center[1] * Math.PI) / 180)) / ((wide ? HOME.spanKm : HOME.spanKm * 1.12) * 512)),
        padding: { left: wide ? panelWidth : 0, right: 0, top: 0, bottom: wide ? 0 : 56 },
      });
    };
    whenReady(() => { view.current.relight(60); frameHome(); });
    map.on('resize', frameHome);

    const tags = Object.values(AIRPORTS).map(({ code, city, lon, lat }) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'tag near city';
      el.dataset.code = code;
      el.textContent = city;
      el.addEventListener('click', (e) => { e.stopPropagation(); now.current.onCity(code); });
      return new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, 8], opacityWhenCovered: '1' }).setLngLat([lon, lat]).addTo(map);
    });
    const el = box.current;
    const tap = (e) => {
      const frame = el.getBoundingClientRect();
      const reach = (pair) => Math.min(...PATHS[pair].map((p) => {
        const s = map.project([p.lon, p.lat]);
        return Math.hypot(s.x - (e.clientX - frame.left), s.y - (e.clientY - frame.top));
      }));
      const [near] = PAIRS.map((pair) => ({ pair, px: reach(pair) })).sort((a, b) => a.px - b.px);
      if (near.px < TAP_REACH) now.current.onRoute(near.pair);
    };
    el.addEventListener('click', tap);

    let frame = 0;
    let started = 0;
    const cruise = (time) => {
      started ||= time;
      const f = calm() ? 0.55 : ((time - started) / 1000 / MAP_RIDE_SECONDS + 0.25) % 1;
      const { flight: current } = now.current;
      if (view.current.visible.now) {
        view.current.layer.movePlane({ ...current.at(f * current.duration), sun: { azimuth: 200, altitude: 55 } });
        map.triggerRepaint();
      }
      frame = requestAnimationFrame(cruise);
    };
    whenReady(() => { frame = requestAnimationFrame(cruise); });
    return () => {
      cancelAnimationFrame(frame);
      map.off('resize', frameHome);
      el.removeEventListener('click', tap);
      tags.forEach((t) => t.remove());
    };
  }, [riding, panelWidth]);

  useEffect(() => {
    if (riding) return;
    const [from, to] = route.split('-');
    box.current.querySelectorAll('.city').forEach((el) => {
      el.classList.toggle('from', el.dataset.code === from);
      el.classList.toggle('to', el.dataset.code === to);
    });
  }, [route, riding]);

  useEffect(() => { whenReady(() => view.current.layer.setClouds(riding ? clouds : null)); }, [clouds, riding]);

  useEffect(() => {
    if (!riding) return undefined;
    const v = view.current;
    let entering = 1;
    let started = 0;
    const place = () => {
      if (!v.ready || !v.visible.now) return;
      const { flight: f } = now.current;
      const state = f.at(clock.min);
      const turn = f.at(Math.min(f.duration, clock.min + 0.6)).heading - f.at(Math.max(0, clock.min - 0.6)).heading;
      v.layer.movePlane(state, clamp((((turn + 540) % 360) - 180) * 0.03, -0.4, 0.4));
      v.relight(state.sun.altitude);
      const angle = f.at(Math.max(0, clock.min - 0.8)).heading + look.orbit;
      const back = mix(CHASE.behindKm, 260, entering);
      const up = mix(CHASE.aboveKm, 220, entering);
      const eye = project(state, angle + 180, back);
      const focus = project(state, angle, CHASE.aheadKm);
      const altitude = state.km * 1000 * HEIGHT_SCALE + up * 1000;
      const drop = Math.tan((mix(CHASE.lookDown, 42, entering) * Math.PI) / 180) * (back + CHASE.aheadKm) * 1000;
      v.map.jumpTo(v.map.calculateCameraOptionsFromTo(new maplibregl.LngLat(eye.lon, eye.lat), altitude, new maplibregl.LngLat(focus.lon, focus.lat), altitude - drop));
    };
    v.place = place;
    v.visible.onShow = place;
    let frame = 0;
    const enter = (time) => {
      started ||= time;
      const f = calm() ? 1 : Math.min(1, (time - started) / 2600);
      entering = (1 - f) ** 3;
      place();
      if (f < 1) frame = requestAnimationFrame(enter);
    };
    whenReady(() => {
      v.map.setPadding({ left: 0, right: 0, top: 0, bottom: 0 });
      v.map.setCenterClampedToGround(false);
      frame = requestAnimationFrame(enter);
    });
    const stop = clock.subscribe(place);

    const el = box.current;
    let grab = null;
    const down = (e) => { grab = { x: e.clientX, orbit: look.orbit }; el.setPointerCapture(e.pointerId); };
    const move = (e) => { if (grab) { look.orbit = grab.orbit - (e.clientX - grab.x) * 0.3; clock.nudge(); } };
    const up = () => { grab = null; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      cancelAnimationFrame(frame);
      stop();
      look.orbit = 0;
      v.place = null;
      v.visible.onShow = null;
      v.map.setCenterClampedToGround(true);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, [rideKey, riding, clock, look]);

  useEffect(() => { view.current.place?.(); }, [flight]);

  // Name tags for sights, shown only while they are close enough to look for.
  useEffect(() => {
    if (!riding || !passes) return undefined;
    const { map } = view.current;
    const tags = passes.map((p) => {
      const el = document.createElement('div');
      el.className = 'tag';
      el.textContent = p.sight.name;
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom', opacityWhenCovered: '1' }).setLngLat([p.sight.lon, p.sight.lat]).addTo(map);
      return { p, el, marker };
    });
    const update = (min) => tags.forEach(({ p, el }) => el.classList.toggle('near', Math.abs(p.min - min) < 9));
    update(clock.min);
    const stop = clock.subscribe(update);
    return () => { stop(); tags.forEach((t) => t.marker.remove()); };
  }, [passes, riding, clock]);

  return <div ref={box} className={riding ? 'skymap riding' : 'skymap'} aria-hidden={riding || undefined} />;
}
