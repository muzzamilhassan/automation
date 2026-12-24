// Public service (#132) S2 — the public home (D13, SVC-38). Signed-out
// visitors to / see this page (S1's proxy rewrites / → /welcome).
// TikTok's reviewers read it: every claim must stay true to the spec.
import Link from 'next/link';
import { Info, LogIn, Link2, Upload, SlidersHorizontal, CalendarClock, ShieldCheck } from 'lucide-react';
import PublicPage, { LinkedText } from '@/components/svc/PublicPage';
import { svcBetaBanner, legalOperator } from '@/lib/svc/svc-legal.mjs';

export const metadata = {
  title: 'Quarry Studio · Post your videos to TikTok',
  description:
    'A free public beta for video creators: sign in with Google, connect your own TikTok, upload a video and post it now or at a time you choose.',
};

const STEPS = [
  { icon: LogIn, title: 'Sign in with Google', text: 'No password to remember. We only get your name, email address and profile picture.' },
  { icon: Link2, title: 'Connect your TikTok', text: 'Log in to TikTok and allow Quarry Studio to read your basic profile and post the videos you confirm. Nothing else.' },
  { icon: Upload, title: 'Upload a video', text: 'MP4 or MOV, up to 100 MB and 10 minutes. It stays private to you.' },
  { icon: CalendarClock, title: 'Post now or Schedule', text: 'Check the post screen, then press Post now, or pick a time. Follow each post on My posts.' },
];

const COMPOSER = [
  'Your TikTok nickname and avatar, so you know which account you are posting to.',
  'Who can see the post, picked from the options TikTok gives your account, with no default. You choose every time.',
  'Comments, Duet and Stitch start switched off. You turn on the ones you want, when TikTok allows them.',
  'A switch to disclose promotional or branded content, with TikTok\'s labels shown before you post.',
  'An optional "AI-generated" label.',
  'TikTok\'s Music Usage Confirmation (and the Branded Content Policy when it applies), right above the button.',
  'A preview of your video and a caption you can edit.',
];

const BETA = [
  'Free: no paid plans, no payments and no ads. Room for 50 creators, then a waitlist.',
  'TikTok only. Facebook and Instagram are not available to creators in the beta.',
  'Scheduled posts go out within about 20 minutes of the time you pick.',
  'Up to 5 TikTok posts per account per day, 10 videos waiting and 30 uploads per 30 days.',
];

const DATA = [
  'Nothing is posted until you press Post now or Schedule.',
  'Uploaded videos are deleted right after they are posted, or after 3 days if you never schedule them.',
  'TikTok tokens are encrypted. We never see your passwords.',
  'Disconnect TikTok or delete your whole account at any time.',
  'We do not sell your data and never show you ads. No watermark is added to your videos.',
];

function Bullets({ items }) {
  return (
    <ul className="mt-3 space-y-2 t-14 text-muted leading-relaxed list-disc pl-5 marker:text-faint">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

export default function WelcomePage() {
  const op = legalOperator();
  const banner = svcBetaBanner(); // null once TikTok has audited the app
  return (
    <PublicPage>
      <div role="note" className="flex items-start gap-2.5 rounded-lg border px-4 py-3 t-13 leading-snug chip-warn" style={{ whiteSpace: 'normal' }}>
        <Info size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
        <p style={{ color: 'inherit' }}>
          <strong>Free public beta.</strong>{banner ? <> {banner}</> : null}
        </p>
      </div>

      <section className="mt-10">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.1] text-balance">
          Post your videos to TikTok, when you choose.
        </h1>
        <p className="t-16 text-muted mt-4 leading-relaxed max-w-2xl text-pretty">
          Quarry Studio is a simple web app for video creators. Sign in with Google, connect your own TikTok account,
          upload a short video you made, and publish it now or schedule it for later.
        </p>
        <div className="flex flex-wrap items-center gap-3 mt-7">
          <Link href="/app/sign-in" className="btn btn-primary h-11 px-5 t-14">
            Sign up with Google
          </Link>
          <a href="#how-it-works" className="btn btn-outline h-11 px-5 t-14">
            How it works
          </a>
        </div>
        <p className="t-12 text-muted mt-3">
          Already signed up? <Link href="/app/sign-in" className="text-accent underline underline-offset-4">Sign in</Link>.
          By signing up you agree to the <Link href="/terms" className="text-accent underline underline-offset-4">Terms</Link> and{' '}
          <Link href="/privacy" className="text-accent underline underline-offset-4">Privacy Policy</Link>.
        </p>
      </section>

      <section id="how-it-works" className="mt-14 scroll-mt-6">
        <h2 className="section-title t-16">How it works</h2>
        <ol className="grid sm:grid-cols-2 gap-3 mt-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card p-4">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex items-center justify-center w-8 h-8 rounded-lg shrink-0"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <s.icon size={16} aria-hidden="true" />
                </span>
                <h3 className="t-14 font-semibold">
                  {i + 1}. {s.title}
                </h3>
              </div>
              <p className="t-13 text-muted mt-2 leading-relaxed">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-14">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal size={16} className="text-muted" aria-hidden="true" />
          <h2 className="section-title t-16">A post screen that follows TikTok&apos;s rules</h2>
        </div>
        <p className="t-14 text-muted mt-3 leading-relaxed">
          Every post is made and confirmed by you. Before anything is sent to TikTok, the post screen shows:
        </p>
        <Bullets items={COMPOSER} />
        <p className="t-14 text-muted mt-3 leading-relaxed">
          Nothing goes to TikTok until you press <strong className="text-ink">Post now</strong> or{' '}
          <strong className="text-ink">Schedule</strong>. For a scheduled post we check your TikTok settings again at
          posting time; if they changed, the post waits for you to confirm again.
        </p>
      </section>

      <section className="mt-14 grid md:grid-cols-2 gap-4">
        <div className="card p-5">
          <h2 className="section-title">Who it is for</h2>
          <p className="t-14 text-muted mt-3 leading-relaxed">
            Individual creators and small channels who want to post their own videos to their own TikTok account from a
            browser, on their own schedule. Connect only TikTok accounts you own.
          </p>
        </div>
        <div className="card p-5">
          <h2 className="section-title">Beta facts</h2>
          <Bullets items={BETA} />
        </div>
      </section>

      <section className="mt-4 grid md:grid-cols-2 gap-4">
        <div className="card p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-muted" aria-hidden="true" />
            <h2 className="section-title">Your data, in short</h2>
          </div>
          <Bullets items={DATA} />
          <p className="t-13 text-muted mt-3">
            Read the full <Link href="/privacy" className="text-accent underline underline-offset-4">Privacy Policy</Link>, or see{' '}
            <Link href="/data-deletion" className="text-accent underline underline-offset-4">how to delete your data</Link>.
          </p>
        </div>
        <div className="card p-5">
          <h2 className="section-title">Who runs it</h2>
          <p className="t-14 text-muted mt-3 leading-relaxed">{op.description}</p>
          <p className="t-14 text-muted mt-3 leading-relaxed">
            Questions or problems: <LinkedText text={op.contactText} />.
          </p>
        </div>
      </section>

      <section className="mt-14 card p-6 flex flex-wrap items-center gap-4">
        <div className="min-w-0">
          <h2 className="section-title">Try the beta</h2>
          <p className="t-13 text-muted mt-1">Free. Sign up with Google, then connect TikTok.</p>
        </div>
        <Link href="/app/sign-in" className="btn btn-primary h-11 px-5 t-14 sm:ml-auto">
          Sign up with Google
        </Link>
      </section>
    </PublicPage>
  );
}
