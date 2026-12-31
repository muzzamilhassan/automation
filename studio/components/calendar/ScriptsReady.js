// How many finished scripts each channel has and until when they last (CR6).
import { Warning } from '@phosphor-icons/react';

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const NAME = { long: ['long video', 'long videos'], short: ['Short', 'Shorts'] };

function Line({ lane, l }) {
  const many = NAME[lane][1];
  if (l.mode === 'finished' || l.mode === 'then-ai') {
    if (l.count == null) return <p>{many[0].toUpperCase() + many.slice(1)}: can&apos;t count right now</p>;
    const after = l.mode === 'then-ai' ? 'then written on the day' : 'then nothing';
    return (
      <p data-low={l.low || undefined}>
        {l.low ? <Warning size={14} weight="bold" aria-label="Running low" /> : null}
        <span><b className="tnum">{l.count}</b> {NAME[lane][l.count === 1 ? 0 : 1]}{l.count && l.until ? `, to ${day.format(new Date(l.until))}` : `, ${after}`}</span>
      </p>
    );
  }
  const word = l.mode === 'research' ? 'topic picked on the day' : l.mode === 'clips' ? 'cut from the long video' : 'written on the day';
  return <p><span>{many[0].toUpperCase() + many.slice(1)}: {word}</span></p>;
}

export default function ScriptsReady({ stock, brand, only }) {
  const rows = Object.entries(stock || {}).filter(([slug, lanes]) => (!only || slug === only) && Object.keys(lanes).length);
  if (!rows.length) return null;
  return (
    <section className="ready" aria-label="Scripts ready">
      <h3 className="t-14 font-semibold text-ink">Scripts ready</h3>
      <ul>
        {rows.map(([slug, lanes]) => (
          <li key={slug} style={{ '--ch': brand(slug).accent }}>
            <h4>{brand(slug).name}</h4>
            {['long', 'short'].filter((k) => lanes[k]).map((k) => <Line key={k} lane={k} l={lanes[k]} />)}
          </li>
        ))}
      </ul>
    </section>
  );
}
