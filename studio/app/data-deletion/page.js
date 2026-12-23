// Public service (#132) S2 — how to delete your data (D13, D11). Words live in
// lib/svc/svc-legal.mjs (one source, tested); this page only lays them out.
import PublicPage, { LegalDoc } from '@/components/svc/PublicPage';
import { SVC_LEGAL_VERSION, legalOperator, deletionSections } from '@/lib/svc/svc-legal.mjs';

export const metadata = {
  title: 'Delete your data · Quarry Studio',
  description: 'How to disconnect TikTok or delete everything Quarry Studio holds about you.',
};

export default function DataDeletionPage() {
  const op = legalOperator();
  return (
    <PublicPage>
      <LegalDoc
        title="Delete your data"
        intro="You can disconnect TikTok or delete everything Quarry Studio holds about you at any time. Here is how."
        effectiveDate={op.effectiveDate}
        version={SVC_LEGAL_VERSION}
        sections={deletionSections(op)}
      />
    </PublicPage>
  );
}
