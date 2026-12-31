'use client';
// One channel's numbers on every platform (PC5). A platform that isn't linked
// says so; a number we couldn't read is a dash, never 0.
import { YoutubeLogo, FacebookLogo, InstagramLogo, ThreadsLogo, TiktokLogo, ArrowUpRight } from '@phosphor-icons/react';

const n = new Intl.NumberFormat();
const num = (v) => (v == null ? '–' : n.format(v));
const bare = (h) => String(h || '').replace(/^@/, '');

const CANT = 'Can’t check right now';

/** `places` = the posting records' own list (which Page or account is linked);
 *  `down` = the live sources that didn't answer. */
export function platformsOf(c, { gained = null, tiktok = null, places = [], down = [] } = {}) {
  const yt = c?.yt && !c.yt.error ? c.yt : null;
  const g = gained || {};
  const linkedTo = (p) => places.find((d) => d.platform === p && (d.linked || d.accountName)) || null;
  const fb = c?.fb || linkedTo('facebook');
  const ig = c?.ig || linkedTo('instagram');
  const metaDown = down.includes('facebook') ? CANT : null;
  return [
    {
      key: 'youtube', name: 'YouTube', icon: YoutubeLogo, linked: Boolean(yt), problem: CANT,
      who: yt?.handle || c?.handle, href: bare(yt?.handle || c?.handle) ? `https://www.youtube.com/@${bare(yt?.handle || c?.handle)}` : null,
      main: [num(yt?.subs), 'subscribers'],
      rest: [[num(g.youtube), 'views in 28 days'], [num(yt?.videos), 'public videos']],
    },
    {
      key: 'facebook', name: 'Facebook', icon: FacebookLogo, linked: Boolean(fb), problem: metaDown, who: c?.fb?.name || fb?.accountName,
      href: c?.fb?.username ? `https://www.facebook.com/${c.fb.username}` : null,
      main: [num(c?.fb?.followers), 'followers'], rest: [[num(g.facebook?.gained), 'plays in 28 days']],
    },
    {
      key: 'instagram', name: 'Instagram', icon: InstagramLogo, linked: Boolean(ig), problem: metaDown, who: c?.ig?.username ? `@${c.ig.username}` : ig?.accountName,
      href: c?.ig?.username ? `https://www.instagram.com/${c.ig.username}/` : null,
      main: [num(c?.ig?.followers), 'followers'], rest: [[num(g.instagram?.gained), 'views in 28 days'], [num(c?.ig?.posts), 'posts']],
    },
    {
      key: 'threads', name: 'Threads', icon: ThreadsLogo, linked: Boolean(c?.threadsHandle), who: c?.threadsHandle ? `@${bare(c.threadsHandle)}` : null,
      href: c?.threadsHandle ? `https://www.threads.net/@${bare(c.threadsHandle)}` : null,
      main: null, rest: [], note: 'Linked. Threads numbers aren’t collected.',
    },
    {
      key: 'tiktok', name: 'TikTok', icon: TiktokLogo, linked: Boolean(tiktok?.name), who: tiktok?.name ? `@${bare(tiktok.name)}` : null,
      href: tiktok?.name ? `https://www.tiktok.com/@${encodeURIComponent(bare(tiktok.name))}` : null,
      main: null, rest: [], note: 'Linked. TikTok numbers aren’t collected.',
    },
  ];
}

export default function PlatformCards({ channel, ...facts }) {
  return (
    <ul className="plat" aria-label="Platforms">
      {platformsOf(channel, facts).map((p) => {
        const Icon = p.icon;
        return (
          <li key={p.key} data-linked={p.linked || undefined}>
            <div className="flex items-center gap-2">
              <Icon size={20} weight="fill" aria-hidden />
              <h3 className="t-13 font-semibold text-ink">{p.name}</h3>
              {p.linked && p.href ? (
                <a href={p.href} target="_blank" rel="noreferrer" className="plat-open" aria-label={`Open ${p.name}`}><ArrowUpRight size={15} weight="bold" aria-hidden /></a>
              ) : null}
            </div>
            {!p.linked ? <p className="t-13 text-muted mt-2">{p.problem || 'Not connected'}</p> : (
              <>
                <p className="t-12 text-muted truncate mt-0.5">{p.who}</p>
                {p.main ? <p className="mt-2 text-ink"><b className="font-title t-24 font-semibold tnum">{p.main[0]}</b> <span className="t-12 text-muted">{p.main[1]}</span></p> : <p className="t-12 text-muted mt-2">{p.note}</p>}
                {p.rest.map(([v, w]) => <p key={w} className="t-12 text-muted"><b className="text-ink font-semibold tnum">{v}</b> {w}</p>)}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
