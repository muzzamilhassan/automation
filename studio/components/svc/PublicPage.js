// Public service (#132) S2 — the frame for the public site (/welcome and the
// legal pages): a small header, the page, and the always-visible footer.
// Server components only; styling uses Studio's global classes (card, chip,
// btn, t-*) because the svc boundary (D1.3) keeps components/ui.js out.
import Link from 'next/link';
import { Pickaxe } from 'lucide-react';
import PublicFooter from '@/components/svc/PublicFooter';
import { splitLinks } from '@/lib/svc/svc-legal.mjs';

const linkClass = 'text-accent underline underline-offset-4 hover:decoration-2';

export default function PublicPage({ children }) {
  return (
    <div className="min-h-screen bg-bg text-ink flex flex-col">
      <header className="border-b border-line bg-surface">
        <div className="max-w-3xl mx-auto px-5 h-14 flex items-center gap-3">
          <Link href="/welcome" className="flex items-center gap-2.5 min-w-0" aria-label="Quarry Studio home">
            <span
              className="flex items-center justify-center w-8 h-8 rounded-lg shrink-0"
              style={{ background: 'var(--accent)' }}
            >
              <Pickaxe size={16} color="var(--accent-ink)" strokeWidth={2.4} aria-hidden="true" />
            </span>
            <span className="font-display font-bold t-16 tracking-tight text-ink">Quarry Studio</span>
          </Link>
          <Link href="/app/sign-in" className="btn btn-outline btn-sm ml-auto">
            Sign in
          </Link>
        </div>
      </header>
      <main className="flex-1 w-full max-w-3xl mx-auto px-5 py-10">{children}</main>
      <PublicFooter />
    </div>
  );
}

// "[text](href)" inside a sentence → real links (same-site via next/link).
export function LinkedText({ text }) {
  return splitLinks(text).map((part, i) => {
    if (typeof part === 'string') return part;
    if (part.href.startsWith('/')) {
      return (
        <Link key={i} href={part.href} className={linkClass}>
          {part.text}
        </Link>
      );
    }
    const external = part.href.startsWith('https://');
    return (
      <a key={i} href={part.href} className={linkClass} {...(external ? { rel: 'noopener noreferrer' } : {})}>
        {part.text}
      </a>
    );
  });
}

// A legal document: title, version line, "on this page" links, sections.
export function LegalDoc({ title, intro, effectiveDate, version, sections }) {
  return (
    <article>
      <h1 className="font-display text-[length:var(--text-2xl)] font-bold tracking-tight leading-tight">{title}</h1>
      <p className="t-12 text-muted mt-2">
        In effect from {effectiveDate} · version {version}
      </p>
      {intro ? <p className="t-14 text-muted mt-4 leading-relaxed">{intro}</p> : null}

      <nav aria-label="On this page" className="card p-4 mt-6">
        <h2 className="overline mb-2">On this page</h2>
        <ol className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 t-13 list-decimal list-inside">
          {sections.map((s) => (
            <li key={s.id} className="text-muted">
              <a href={`#${s.id}`} className="text-ink hover:underline underline-offset-4">
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <LegalSections sections={sections} />
    </article>
  );
}

export function LegalSections({ sections }) {
  return sections.map((s) => (
    <section key={s.id} id={s.id} className="mt-9 scroll-mt-6">
      <h2 className="t-16 font-semibold tracking-tight">{s.title}</h2>
      {s.body.map((b, i) =>
        typeof b === 'string' ? (
          <p key={i} className="t-14 text-muted mt-3 leading-relaxed">
            <LinkedText text={b} />
          </p>
        ) : (
          <ul key={i} className="mt-3 space-y-1.5 t-14 text-muted leading-relaxed list-disc pl-5 marker:text-faint">
            {b.list.map((item, j) => (
              <li key={j}>
                <LinkedText text={item} />
              </li>
            ))}
          </ul>
        ),
      )}
    </section>
  ));
}
