# SkyWays

Pick the right side of the plane. Enter a flight number and see the route in 3D, the view from each window, where the sun falls, how cloudy it will be, and which seat to choose.

This is a proof of concept for nonstop flights between Bengaluru, Delhi and Mumbai, in both directions.

## Ways in

- Type a flight number, or paste a whole booking confirmation.
- Link straight to a flight: `/?q=6E869 28 Dec`
- Use the bookmark button on any airline page. It sends only flight numbers and a date.

## Seat colours

Green, amber and red rate each seat for your flight: view, sun and wing. They do not show live bookings, because airlines do not publish those. Use “Mark taken seats” to copy the taken ones from your airline’s map, and the pick moves to the best seat left.

## How a seat is chosen

- **Path:** real flights on each route, recorded by the OpenSky Network on 27 December 2026.
- **Sun:** the sun's position is worked out for every minute of the flight and compared with the plane's heading.
- **Views:** 33 landmarks, each checked for distance, angle, daylight, forecast cloud and whether the wing hides it from that row.
- **Clouds:** hourly low, mid and high cloud from Open-Meteo, up to 14 days ahead.
- **Timetable:** a snapshot for 28 December 2026 from ixigo.

Flights may be routed differently on the day, and seat positions are typical for each aircraft type rather than exact for each airline.

## Run it

```bash
npm install
npm run dev
npm test
```

No API keys are needed.

`scripts/build-tracks.mjs` turns raw OpenSky track files into `src/data/tracks.json`.
