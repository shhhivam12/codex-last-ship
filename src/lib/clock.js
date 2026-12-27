import { useSyncExternalStore } from 'react';

// The playhead lives outside React so the map and windows can follow it every frame without re-rendering.
export function createClock() {
  let min = 0;
  let end = 0;
  let playing = false;
  let last = 0;
  let speed = 1;
  let frame = 0;
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn(min, playing));
  const tick = (now) => {
    if (!playing) return;
    min = Math.min(end, min + Math.min(0.1, (now - last) / 1000) * speed);
    last = now;
    if (min >= end) playing = false;
    emit();
    if (playing) frame = requestAnimationFrame(tick);
  };
  const clock = {
    get min() { return min; },
    get playing() { return playing; },
    load(duration, seconds) { clock.pause(); end = duration; speed = duration / seconds; min = 0; emit(); },
    seek(value) { min = Math.min(end, Math.max(0, value)); emit(); },
    play() {
      if (playing) return;
      if (min >= end) min = 0;
      playing = true;
      last = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
      emit();
    },
    pause() { playing = false; cancelAnimationFrame(frame); emit(); },
    nudge: emit,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return clock;
}

export const useMinute = (clock) => useSyncExternalStore(clock.subscribe, () => Math.round(clock.min));
export const useSmoothMinute = (clock) => useSyncExternalStore(clock.subscribe, () => Math.round(clock.min * 10) / 10);
export const usePlaying = (clock) => useSyncExternalStore(clock.subscribe, () => clock.playing);
