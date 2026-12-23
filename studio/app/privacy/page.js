// Public service (#132) S2 — Privacy Policy (D13). Words live in
// lib/svc/svc-legal.mjs (one source, tested); this page only lays them out.
import PublicPage, { LegalDoc } from '@/components/svc/PublicPage';
import { SVC_LEGAL_VERSION, legalOperator, privacySections } from '@/lib/svc/svc-legal.mjs';

export const metadata = {
  title: 'Privacy Policy · Quarry Studio',
  description: 'What Quarry Studio collects, why, how long it keeps it, and how to delete it.',
};

export default function PrivacyPage() {
  const op = legalOperator();
  return (
    <PublicPage>
      <LegalDoc
        title="Privacy Policy"
        intro="This policy explains, in plain English, what Quarry Studio collects, why, who else handles it, how long it is kept and how you can delete it."
        effectiveDate={op.effectiveDate}
        version={SVC_LEGAL_VERSION}
        sections={privacySections(op)}
      />
    </PublicPage>
  );
}
