import { useMemo } from 'react';
import { useMinute, usePlaying, useSmoothMinute } from '../lib/clock.js';
import { clockTime, glareSpans } from '../lib/words.js';

const percent = (min, flight) => `${(100 * min) / flight.duration}%`;

function Lane({ side, flight, spans, passes, minute, onSeek }) {
  return (
    <div className={`lane ${side}`}>
      <span className="lane-name">{side === 'left' ? 'Left' : 'Right'}</span>
      <div className="lane-bar">
        {spans.map(([from, to]) => <i key={from} className="glare" style={{ left: percent(from, flight), width: percent(to - from, flight) }} />)}
        {passes.map((p) => (
          <button key={p.sight.id} type="button" className={Math.abs(p.min - minute) < 4 ? 'stop on' : 'stop'} style={{ left: percent(p.min, flight) }} onClick={() => onSeek(p.min)} aria-label={`${p.sight.name}, ${side} side, ${clockTime(flight, p.min)}`} title={p.sight.name} />
        ))}
      </div>
    </div>
  );
}

function Scrubber({ flight, clock, onSeek }) {
  const minute = useSmoothMinute(clock);
  return (
    <div className="scrub">
      <span className="done" style={{ width: percent(minute, flight) }} />
      <span className="head" style={{ left: percent(minute, flight) }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1c1 0 1.700 1.400 1.700 3.200v4.500l8.600 5.400v2.200l-8.600-2.500v4.100l2.700 2v1.700L12 20.500l-4.400 1.100v-1.700l2.700-2v-4.100l-8.600 2.500v-2.200l8.600-5.400V4.200C10.300 2.400 11 1 12 1z" /></svg></span>
      <input type="range" min="0" max={flight.duration} step="0.1" value={minute} onChange={(e) => onSeek(Number(e.target.value))} aria-label="Move through the flight" aria-valuetext={clockTime(flight, minute)} />
    </div>
  );
}

export function Timeline({ flight, clock, passes, from, to, children }) {
  const minute = useMinute(clock);
  const playing = usePlaying(clock);
  const spans = useMemo(() => glareSpans(flight.samples), [flight]);
  const seek = (min) => { clock.pause(); clock.seek(min); };
  const now = passes.reduce((a, p) => (Math.abs(p.min - minute) < Math.abs((a?.min ?? Infinity) - minute) ? p : a), null);
  const close = now && Math.abs(now.min - minute) < 9 ? now : null;
  const next = passes.find((p) => p.min > minute);

  return (
    <section className="timeline" aria-label="Flight timeline">
      {children}
      <button type="button" className="play" onClick={() => (playing ? clock.pause() : clock.play())} aria-label={playing ? 'Pause the flight' : 'Play the flight'}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M7 5h3.5v14H7zM13.500 5H17v14h-3.500z" /> : <path d="M8 4.800v14.400L19.500 12z" />}</svg>
      </button>
      <div className="lanes">
        <Lane side="left" {...{ flight, minute }} spans={spans.left} passes={passes.filter((p) => p.side === 'left')} onSeek={seek} />
        <Scrubber {...{ flight, clock, onSeek: seek }} />
        <Lane side="right" {...{ flight, minute }} spans={spans.right} passes={passes.filter((p) => p.side === 'right')} onSeek={seek} />
      </div>
      <p className="caption">
        <b>{clockTime(flight, minute)}</b>
        {close ? <span>{close.sight.name}, on the {close.side}. {close.sight.note}</span>
          : next ? <span>Next up: {next.sight.name}, on the {next.side}, at {clockTime(flight, next.min)}.</span>
            : <span>{minute < 2 ? `Climbing out of ${from}.` : `Coming in to ${to}.`}</span>}
        <span className="key"><i className="key-sun" />Direct sun<i className="key-stop" />Sight</span>
      </p>
    </section>
  );
}
