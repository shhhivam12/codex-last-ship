// Cabin and wing positions in metres from the nose, approximated from public airport-planning drawings.
export const AIRCRAFT = {
  A320: { name: 'A320', rows: 31, firstRow: 5.6, pitch: 0.74, halfWidth: 1.85, wing: { rootFront: 12.6, rootBack: 19.4, tipFront: 20.4, tipBack: 22, span: 17.5 } },
  A321: { name: 'A321', rows: 39, firstRow: 5.6, pitch: 0.74, halfWidth: 1.85, wing: { rootFront: 16.9, rootBack: 23.7, tipFront: 24.7, tipBack: 26.3, span: 17.5 } },
  B737: { name: '737 MAX', rows: 32, firstRow: 5.4, pitch: 0.74, halfWidth: 1.77, wing: { rootFront: 14.2, rootBack: 21.2, tipFront: 22.4, tipBack: 24, span: 17.6 } },
};
export const WING_DROP = 1.3;
export const WING_RISE = 0.087;
export const COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F'];

export const AIRLINES = {
  '6E': { name: 'IndiGo', aircraft: 'A320' },
  AI: { name: 'Air India', aircraft: 'A320' },
  QP: { name: 'Akasa Air', aircraft: 'B737' },
  IX: { name: 'Air India Express', aircraft: 'B737' },
};
