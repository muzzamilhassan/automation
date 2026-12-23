// Public service (#132) S2 — the footer on every public page. SVC-38: the
// Privacy, Terms and Data deletion links are plain links, always visible at
// every width (no menu, no toggle). Server component; svc boundary (D1.3).
import Link from 'next/link';
import { PUBLIC_SITE_LINKS, legalOperator } from '@/lib/svc/svc-legal.mjs';

export default function PublicFooter() {
  const op = legalOperator();
  return (
    <footer className="border-t border-line mt-14">
      <div className="max-w-3xl mx-auto px-5 py-8">
        <nav aria-label="Legal and site links">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 t-13">
            {PUBLIC_SITE_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-ink underline underline-offset-4 decoration-line-strong hover:decoration-current">
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              {op.supportEmail ? (
                <a href={`mailto:${op.supportEmail}`} className="text-ink underline underline-offset-4 decoration-line-strong hover:decoration-current">
                  Contact
                </a>
              ) : (
                <span className="text-muted">Contact: support email coming soon</span>
              )}
            </li>
          </ul>
        </nav>
        <p className="t-12 text-muted mt-4 leading-relaxed max-w-2xl">
          Quarry Studio is run by {op.name}, an individual developer. Free public beta. Not affiliated with, endorsed by
          or sponsored by TikTok, Google or Meta.
        </p>
      </div>
    </footer>
  );
}
