// Public service (#132) S2 — the status link a deletion confirmation code
// points to (D11: Meta's data-deletion callback returns
// /data-deletion/status/<code>; the in-app delete gives the same code).
// It shows the code and what happens next. It does not look the code up and
// shows no personal data; a bad code is a 404.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PublicPage, { LinkedText } from '@/components/svc/PublicPage';
import { legalOperator, normalizeDeletionCode } from '@/lib/svc/svc-legal.mjs';

export const metadata = {
  title: 'Deletion request · Quarry Studio',
  robots: { index: false },
};

export default async function DeletionStatusPage({ params }) {
  const { code: raw } = await params;
  const code = normalizeDeletionCode(raw);
  if (!code) notFound();
  const op = legalOperator();
  return (
    <PublicPage>
      <h1 className="font-display text-[length:var(--text-2xl)] font-bold tracking-tight leading-tight">Deletion request</h1>
      <div className="card p-5 mt-6">
        <p className="overline">Confirmation code</p>
        <p className="font-mono t-16 text-ink mt-1.5 break-all">{code}</p>
      </div>
      <p className="t-14 text-muted mt-6 leading-relaxed">
        Quarry Studio gives this code when it receives a request to delete someone&apos;s data, from inside the app,
        by email or from Facebook. Deletion normally finishes within 24 hours and always within 30 days. This page does
        not show any personal details.
      </p>
      <p className="t-14 text-muted mt-3 leading-relaxed">
        Posts already published stay on TikTok; delete them in the TikTok app. To ask about this request, email{' '}
        <LinkedText text={op.contactText} /> with the code.
      </p>
      <p className="t-14 mt-6">
        <Link href="/data-deletion" className="text-accent underline underline-offset-4">
          How data deletion works
        </Link>
      </p>
    </PublicPage>
  );
}
