import { daylight } from './flight.js';
import { mix } from './geo.js';
import { skyColours } from './sky.js';

const DAY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const NIGHT = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png';
const TERRAIN = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

const NOW = { duration: 0, delay: 0 };

export const createStyle = (exaggeration) => ({
  version: 8,
  sources: {
    day: { type: 'raster', tiles: [DAY], tileSize: 256, maxzoom: 12 },
    night: { type: 'raster', tiles: [NIGHT], tileSize: 256, maxzoom: 8 },
    ground: { type: 'raster-dem', tiles: [TERRAIN], tileSize: 256, maxzoom: 11, encoding: 'terrarium' },
  },
  layers: [
    { id: 'base', type: 'background', paint: { 'background-color': '#16324a' } },
    { id: 'day', type: 'raster', source: 'day', paint: { 'raster-brightness-max-transition': NOW, 'raster-saturation': 0.02, 'raster-contrast': 0.06, 'raster-fade-duration': 150 } },
    { id: 'night', type: 'raster', source: 'night', paint: { 'raster-opacity': 0, 'raster-opacity-transition': NOW, 'raster-contrast': 0.1 } },
  ],
  terrain: { source: 'ground', exaggeration },
  sky: { 'sky-color': '#2468b2', 'horizon-color': '#bedcf0', 'fog-color': '#bedcf0', 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75 },
});

// Repaints the ground and sky for the sun's height, skipping changes too small to see.
export function createLighting(map) {
  let shown = null;
  return (altitude) => {
    if (shown !== null && Math.abs(shown - altitude) < 0.6) return;
    shown = altitude;
    const light = daylight(altitude);
    const sky = skyColours(altitude);
    map.setPaintProperty('day', 'raster-brightness-max', mix(0.3, 1, light));
    map.setPaintProperty('night', 'raster-opacity', 0.8 * (1 - light));
    // The map keeps terrain textures while the camera is still, so a paused flight would stay in its old light.
    map.terrain?.tileManager?.releaseAllRTT?.();
    map.getContainer().style.background = sky.low;
    map.setSky({ 'sky-color': sky.top, 'horizon-color': sky.low, 'fog-color': sky.low, 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75 });
  };
}
