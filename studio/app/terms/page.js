// Public service (#132) S2 — Terms of Service (D13). Words live in
// lib/svc/svc-legal.mjs (one source, tested); this page only lays them out.
import PublicPage, { LegalDoc } from '@/components/svc/PublicPage';
import { SVC_LEGAL_VERSION, legalOperator, termsSections } from '@/lib/svc/svc-legal.mjs';

export const metadata = {
  title: 'Terms of Service · Quarry Studio',
  description: 'The rules for using the Quarry Studio free beta.',
};

export default function TermsPage() {
  const op = legalOperator();
  return (
    <PublicPage>
      <LegalDoc
        title="Terms of Service"
        intro="These are the rules for using Quarry Studio, a free beta for posting your own videos to your own TikTok account."
        effectiveDate={op.effectiveDate}
        version={SVC_LEGAL_VERSION}
        sections={termsSections(op)}
      />
    </PublicPage>
  );
}
