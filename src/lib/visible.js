// Tracks whether an element is on screen, so off-screen maps can skip drawing.
export function watchVisible(el) {
  const state = { now: true, onShow: null, stop: () => observer.disconnect() };
  const observer = new IntersectionObserver(([entry]) => {
    const shown = entry.isIntersecting && !state.now;
    state.now = entry.isIntersecting;
    if (shown) state.onShow?.();
  });
  observer.observe(el);
  return state;
}
