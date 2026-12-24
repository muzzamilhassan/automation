// Public service S1 (spec 2026-12-23, D3) — creator sign-in at /app/sign-in.
// Server-rendered so it can say, from SVC_OPEN at request time, whether
// sign-up is open (off by default: new accounts are waitlisted). ?error=
// shows only fixed messages for known codes; ?next= keeps only creator pages.
import { isSvcOpen, safeSvcNext } from '@/lib/svc/svc-paths.mjs';
import { SVC_LEGAL_VERSION, svcBetaBanner } from '@/lib/svc/svc-legal.mjs';
import { SvcBrand, SvcFooter, SvcGoogleSignIn } from '@/components/svc/SvcShell';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in · Quarry Studio' };

const ERRORS = {
  google_expired: 'The sign-in took too long or was started in another tab. Please try again.',
  google_failed: 'Google did not confirm your account (a verified email is needed). Please try again.',
  signup_limited: 'Too many new accounts from this network in the last hour. Please try again later.',
  unavailable: 'Quarry Studio cannot reach its database right now. Please try again in a minute.',
  deleting: 'This account is being deleted. You can sign up again once that is finished.',
};

const one = (v) => (Array.isArray(v) ? v[0] : v);

export default async function SvcSignInPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const error = ERRORS[one(sp.error)] || '';
  const next = safeSvcNext(one(sp.next));
  const open = isSvcOpen();
  return (
    <div className="min-h-screen bg-bg flex flex-col items-center justify-center px-4 page-glow">
      <div className="w-full max-w-sm card p-7 pop-in">
        <div className="mb-5"><SvcBrand /></div>
        <h1 className="font-display font-bold t-18 text-ink mb-1">Sign in or sign up</h1>
        <p className="t-13 text-faint mb-5 leading-relaxed">
          Post your own videos to your own TikTok account, now or at a time you choose. Free beta.
        </p>
        <SvcGoogleSignIn next={next} legalVersion={SVC_LEGAL_VERSION} open={open} error={error} />
        {svcBetaBanner() ? <p className="t-11 text-faint mt-5 leading-relaxed">{svcBetaBanner()}</p> : null}
      </div>
      <SvcFooter />
    </div>
  );
}
