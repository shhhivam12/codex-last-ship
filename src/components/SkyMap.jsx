import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { bearing, distanceKm, interpolate, mix } from '../lib/geo.js';
import { createLighting, createStyle } from '../lib/mapStyle.js';
import { HEIGHT_SCALE, createSkyLayer } from '../lib/scene.js';

const CHASE = { behindKm: 44, aboveKm: 10.5, aheadKm: 40, lookDown: 9 };
const MAP_RIDE_SECONDS = 36;

const project = (from, headingDeg, km) => {
  const h = (headingDeg * Math.PI) / 180;
  const lat = from.lat + (km * Math.cos(h)) / 111.2;
  return { lat, lon: from.lon + (km * Math.sin(h)) / (111.2 * Math.cos((from.lat * Math.PI) / 180)) };
};

function overview(map, flight, padding) {
  const a = flight.points[0];
  const b = flight.points.at(-1);
  const middle = interpolate(a, b, 0.5);
  const km = distanceKm(a, b);
  const height = map.getContainer().clientHeight;
  return {
    center: [middle.lon, middle.lat],
    bearing: bearing(a, b) - 24,
    pitch: 52,
    zoom: Math.log2((height * 40075 * Math.cos((middle.lat * Math.PI) / 180)) / (km * 1.5 * 512)),
    padding,
  };
}

export function SkyMap({ flight, clock, clouds, passes, riding, panelWidth, from, to }) {
  const box = useRef(null);
  const view = useRef(null);

  useEffect(() => {
    const map = new maplibregl.Map({
      container: box.current,
      style: createStyle(2),
      center: [77, 20],
      zoom: 4.4,
      pitch: 50,
      maxPitch: 89,
      interactive: false,
      attributionControl: false,
      canvasContextAttributes: { antialias: true },
    });
    const layer = createSkyLayer();
    view.current = { map, layer, ready: false, orbit: 0, queue: [] };
    map.on('load', () => {
      map.addLayer(layer);
      view.current.relight = createLighting(map);
      view.current.ready = true;
      view.current.queue.splice(0).forEach((fn) => fn());
    });
    return () => map.remove();
  }, []);

  const whenReady = (fn) => {
    const v = view.current;
    if (v.ready) fn();
    else v.queue.push(fn);
  };

  useEffect(() => {
    whenReady(() => {
      const { map, layer, relight } = view.current;
      layer.setRoute(flight.points, riding);
      layer.showPlane(true);
      if (riding) return;
      relight(60);
      const wide = window.innerWidth > 860;
      map.flyTo({ ...overview(map, flight, wide ? { left: panelWidth, right: 0, top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: 0 }), duration: 1800, essential: true });
    });
  }, [flight, riding, panelWidth]);

  // Before a flight is chosen, a plane flies the route on repeat, between two named cities.
  useEffect(() => {
    if (riding) return undefined;
    const { map } = view.current;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tags = [from, to].map(({ city, lon, lat }) => {
      const el = document.createElement('div');
      el.className = 'tag near city';
      el.textContent = city;
      return new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, 8], opacityWhenCovered: '1' }).setLngLat([lon, lat]).addTo(map);
    });
    let frame = 0;
    let started = 0;
    const cruise = (now) => {
      started ||= now;
      const f = calm ? 0.55 : ((now - started) / 1000 / MAP_RIDE_SECONDS + 0.25) % 1;
      const state = flight.at(f * flight.duration);
      view.current.layer.movePlane({ ...state, sun: { azimuth: 200, altitude: 55 } });
      map.triggerRepaint();
      if (!calm) frame = requestAnimationFrame(cruise);
    };
    whenReady(() => { frame = requestAnimationFrame(cruise); });
    return () => { cancelAnimationFrame(frame); tags.forEach((t) => t.remove()); };
  }, [flight, riding, from, to]);

  useEffect(() => { whenReady(() => view.current.layer.setClouds(riding ? clouds : null)); }, [clouds, riding]);

  useEffect(() => {
    if (!riding) return undefined;
    const v = view.current;
    let entering = 1;
    let started = 0;
    const place = () => {
      if (!v.ready) return;
      const state = flight.at(clock.min);
      const turn = flight.at(Math.min(flight.duration, clock.min + 0.6)).heading - flight.at(Math.max(0, clock.min - 0.6)).heading;
      v.layer.movePlane(state, Math.max(-0.4, Math.min(0.4, (((turn + 540) % 360) - 180) * 0.03)));
      v.relight(state.sun.altitude);
      const smooth = flight.at(Math.max(0, clock.min - 0.8)).heading;
      const angle = smooth + v.orbit;
      const back = mix(CHASE.behindKm, 260, entering);
      const up = mix(CHASE.aboveKm, 220, entering);
      const eye = project(state, angle + 180, back);
      const focus = project(state, angle, CHASE.aheadKm);
      const altitude = state.km * 1000 * HEIGHT_SCALE;
      v.map.jumpTo(v.map.calculateCameraOptionsFromTo(
        new maplibregl.LngLat(eye.lon, eye.lat), altitude + up * 1000,
        new maplibregl.LngLat(focus.lon, focus.lat), altitude + up * 1000 - Math.tan((mix(CHASE.lookDown, 42, entering) * Math.PI) / 180) * (back + CHASE.aheadKm) * 1000,
      ));
    };
    let frame = 0;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const enter = (now) => {
      started ||= now;
      const f = calm ? 1 : Math.min(1, (now - started) / 2600);
      entering = (1 - f) ** 3;
      place();
      if (f < 1) frame = requestAnimationFrame(enter);
    };
    whenReady(() => {
      v.map.stop();
      v.map.setPadding({ left: 0, right: 0, top: 0, bottom: 0 });
      v.map.setCenterClampedToGround(false);
      v.layer.showPlane(true);
      frame = requestAnimationFrame(enter);
    });
    const stop = clock.subscribe(place);

    const el = box.current;
    let grab = null;
    const down = (e) => { grab = { x: e.clientX, orbit: v.orbit }; el.setPointerCapture(e.pointerId); };
    const move = (e) => { if (grab) { v.orbit = grab.orbit - (e.clientX - grab.x) * 0.3; place(); } };
    const up = () => { grab = null; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      cancelAnimationFrame(frame);
      stop();
      v.orbit = 0;
      v.map.setCenterClampedToGround(true);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, [flight, riding, clock]);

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

  return <div ref={box} className={riding ? 'skymap riding' : 'skymap'} aria-hidden="true" />;
}
