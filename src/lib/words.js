const FORMAT = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const clockTime = (flight, min) => FORMAT.format(new Date(flight.takeoff.getTime() + min * 60000));

export const longDate = (iso) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00Z`));

export const duration = (min) => {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`;
};

export function glareSpans(samples) {
  const spans = { left: [], right: [] };
  for (const { min, sun } of samples) {
    if (!sun.glare) continue;
    const list = spans[sun.side];
    const last = list.at(-1);
    if (last && min - last[1] <= 2) last[1] = min + 1;
    else list.push([min, min + 1]);
  }
  return spans;
}

const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export function reasons({ flight, rating, clouds, cloudsFailed }) {
  const { side, sun, passes, best } = rating;
  const far = side === 'left' ? 'right' : 'left';
  const top = passes.filter((p) => p.side === side).sort((a, b) => b.value - a.value).slice(0, 3).sort((a, b) => a.min - b.min);
  const lines = [];

  if (!sun.day) lines.push({ key: 'sun', title: 'No sun to dodge', text: 'It is dark for the whole flight, so either side is fine for sleeping.' });
  else if (sun[side] <= 5) lines.push({ key: 'sun', title: 'In the shade', text: sun[far] > 5 ? `Direct sun hits the ${far} side for ${duration(sun[far])}. Yours gets ${sun[side] ? `about ${duration(sun[side])}` : 'none'}.` : 'The sun stays high or ahead, so neither side gets much glare.' });
  else lines.push({ key: 'sun', title: `${duration(sun[side])} of direct sun`, text: `The ${far} side gets ${sun[far] ? duration(sun[far]) : 'none'}. Pick “No sun” above if you plan to sleep.` });

  if (top.length) lines.push({ key: 'view', title: list(top.map((p) => p.sight.name)), text: top.every((p) => p.light < 0.3) ? 'City lights are the show after dark, and the best are on this side.' : `Best seen around ${list(top.map((p) => clockTime(flight, p.min)))}.` });
  else lines.push({ key: 'view', title: 'A quiet view', text: 'Nothing notable passes on this side at this hour.' });

  if (clouds) {
    const cover = clouds.reduce((s, c) => s + Math.max(c.low, c.mid), 0) / clouds.length;
    lines.push({ key: 'cloud', title: cover < 0.2 ? 'Clear skies forecast' : cover < 0.55 ? 'Some cloud forecast' : 'Mostly cloudy forecast', text: `About ${Math.round(cover * 100)}% cloud below you along the route.` });
  } else if (cloudsFailed) lines.push({ key: 'cloud', title: 'No cloud forecast', text: 'The weather service did not answer, so this pick assumes clear skies.' });

  lines.push({ key: 'row', title: `Row ${best.row} is ${{ front: 'ahead of the wing', wing: 'over the wing', back: 'behind the wing' }[best.zone]}`, text: best.zone === 'front' ? 'Nothing blocks the ground, and it is quieter than the back.' : 'You can see past the wing to most of the sights.' });
  return lines;
}
