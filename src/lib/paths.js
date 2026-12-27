import tracks from '../data/tracks.json';

export const PATHS = Object.fromEntries(
  Object.entries(tracks).map(([route, t]) => [route, t.points.map(([lon, lat, km, min]) => ({ lon, lat, km, min }))]),
);
export const PAIRS = ['BLR-DEL', 'BLR-BOM', 'DEL-BOM'];
export const reverse = (route) => route.split('-').reverse().join('-');
export const othersThan = (route) => PAIRS.filter((p) => p !== route && p !== reverse(route));
