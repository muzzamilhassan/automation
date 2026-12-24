// Public service (#132) slice S2 — the words on the public site and legal
// pages: /welcome, /privacy, /terms, /data-deletion (+ /status/[code]).
// Spec: docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md
// (D13, D6, D11, N4, N6, N7). Tests: tests/svc-public-site.test.mjs.
//
// Pure and dependency-free (plain `node --test` loads it; svc boundary D1.3).
// Every claim here must stay true to the spec — TikTok's reviewers read it.
//
// Env (all optional, read at render time; the pages are static, so a change
// shows after the next deploy):
//   SVC_SUPPORT_EMAIL        public support address (N4: a dedicated Gmail).
//                            Unset → SVC_SUPPORT_EMAIL_DEFAULT below; empty
//                            or malformed → a placeholder sentence.
//                            NOT SVC_OPERATOR_EMAIL: that is the owner's
//                            private sign-in address and is never shown.
//   SVC_OPERATOR_NAME        defaults to the owner's name (N4).
//   SVC_LEGAL_EFFECTIVE_DATE YYYY-MM-DD, defaults to SVC_LEGAL_VERSION.
//   SVC_GOVERNING_LAW        e.g. "Pakistan"; unset → neutral wording (D13
//                            leaves the governing law to the owner).

export const SVC_LEGAL_VERSION = '2026-12-23';
export const SVC_SITE_URL = 'https://quarry-studio.vercel.app';

// PLACEHOLDER — the support Gmail (N4) does not exist yet. When the owner
// creates it, put the address here (one line), or set SVC_SUPPORT_EMAIL in
// Vercel. Empty = every page shows "support email coming soon" instead of
// an address. Never put the owner's private sign-in address here.
export const SVC_SUPPORT_EMAIL_DEFAULT = '';

// N7, word for word.
export const SVC_BETA_BANNER = 'TikTok posts are private until TikTok completes its review of Quarry Studio.';

// docs/qa/svc-beta-banner-qa.md: the public pages drop the notice once TikTok has audited the app
// (SVC_TIKTOK_AUDITED=on — the same rule as svc-auth.mjs creatorView and svc-tiktok-connect.mjs).
export function svcTiktokAudited(env = process.env) {
  return String(env?.SVC_TIKTOK_AUDITED ?? '').trim().toLowerCase() === 'on';
}

/** The notice for /welcome and /app/sign-in, or null once TikTok has audited the app. */
export function svcBetaBanner(env = process.env) {
  return svcTiktokAudited(env) ? null : SVC_BETA_BANNER;
}

// Footer links (SVC-38: visible, never behind a menu).
export const PUBLIC_SITE_LINKS = [
  { href: '/welcome', label: 'Home' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/data-deletion', label: 'Data deletion' },
];

const DEFAULT_OPERATOR_NAME = 'Muzzamil Hassan';
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const NAME_RE = /^[\p{L}][\p{L} .'-]{1,79}$/u;

const clean = (v) => (typeof v === 'string' ? v.trim() : '');

// The public support address: env first, else the constant; never a
// malformed value and never SVC_OPERATOR_EMAIL.
export function supportEmailFrom(env = process.env, fallback = SVC_SUPPORT_EMAIL_DEFAULT) {
  const email = clean(env.SVC_SUPPORT_EMAIL) || clean(fallback);
  return EMAIL_RE.test(email) ? email : null;
}

export function legalOperator(env = process.env) {
  const supportEmail = supportEmailFrom(env);
  const rawName = clean(env.SVC_OPERATOR_NAME);
  const name = NAME_RE.test(rawName) ? rawName : DEFAULT_OPERATOR_NAME;
  const date = clean(env.SVC_LEGAL_EFFECTIVE_DATE);
  const law = clean(env.SVC_GOVERNING_LAW);
  return {
    name,
    isIndividual: true,
    description: `Quarry Studio is built and run by ${name}, an individual developer (not a company), who also uses Quarry Studio as one of its users to post videos to the developer's own channels.`,
    supportEmail,
    contactReady: Boolean(supportEmail),
    // Markdown-style link (see splitLinks) or a plain placeholder sentence.
    contactText: supportEmail
      ? `[${supportEmail}](mailto:${supportEmail})`
      : 'the support email address (coming soon on this page)',
    effectiveDate: DATE_RE.test(date) ? date : SVC_LEGAL_VERSION,
    governingLaw: NAME_RE.test(law) ? law : null,
  };
}

// "[text](href)" → link parts. Only same-site paths, mailto: and https:
// links become links; anything else stays plain text.
const LINK_RE = /\[([^\]]+)\]\(((?:\/|mailto:|https:\/\/)[^)\s]*)\)/g;

export function splitLinks(text) {
  const out = [];
  let last = 0;
  for (const m of String(text).matchAll(LINK_RE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push({ text: m[1], href: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

// D11: confirmation codes are 16 chars [A-Z0-9].
export function normalizeDeletionCode(code) {
  if (typeof code !== 'string') return null;
  const up = code.toUpperCase();
  return /^[A-Z0-9]{16}$/.test(up) ? up : null;
}

const TIKTOK_REVOKE =
  'In the TikTok app: Profile → Menu → Settings and privacy → Security → Manage app permissions → Quarry Studio → Remove access.';

/* --------------------------------- privacy -------------------------------- */
// Section = { id, title, body: [paragraph string | { list: [string] }] }

export function privacySections(op) {
  const contact = op.contactText;
  return [
    {
      id: 'who',
      title: 'Who runs Quarry Studio',
      body: [
        op.description,
        `In this policy, "we" means ${op.name}, the operator. You can reach the operator at ${contact}.`,
        'Quarry Studio is a free public beta. It lets you sign in with Google, connect your own TikTok account, upload a video and publish it to that account now or at a time you choose.',
        'During the beta it is TikTok only: Facebook and Instagram are not offered to creators.',
      ],
    },
    {
      id: 'collect',
      title: 'What we collect',
      body: [
        'When you sign in with Google (we ask only for "openid email profile"):',
        { list: ['your email address', 'your name', 'your profile picture', 'your Google account ID'] },
        'When you connect TikTok (we ask only for the scopes user.info.basic and video.publish):',
        {
          list: [
            'your TikTok open_id (the ID TikTok gives Quarry Studio for your account)',
            'your TikTok nickname and avatar',
            'an access token and a refresh token, which let Quarry Studio post the videos you confirm',
            'each time you open the post screen, your current TikTok posting options (who can see the post, whether comments, Duet and Stitch are allowed, and the longest video you can post)',
          ],
        },
        'What you give us:',
        {
          list: [
            'the videos you upload',
            'the caption and the settings you choose for each post, and the time you pressed Post now or Schedule (your consent)',
            'post records: status, scheduled time, the TikTok post ID and link, and any error',
          ],
        },
        'To keep the service working and safe:',
        {
          list: [
            'a sign-in cookie that keeps you signed in for up to 30 days',
            'your browser name (user agent) for each sign-in, so you can tell your devices apart',
            'your IP address, stored only as a one-way hash, to limit sign-up abuse',
          ],
        },
        'We never see or store your Google or TikTok password. We do not read your TikTok followers, messages, existing videos or analytics.',
      ],
    },
    {
      id: 'use',
      title: 'How we use it',
      body: [
        'Quarry Studio uses your data only to:',
        {
          list: [
            'sign you in and show you your own account, videos and posts',
            'show your TikTok nickname and avatar on your account card and on the post screen (user.info.basic)',
            'publish a video to your TikTok account only when you tell it to, by pressing Post now or Schedule (video.publish)',
            'show you whether each post worked',
            'enforce the beta limits and stop abuse',
            'answer you when you contact support',
          ],
        },
        'We do not sell your data. We never show you ads, and we do not use your data or videos for advertising, profiling or training AI models. We do not add watermarks or change your video.',
      ],
    },
    {
      id: 'share',
      title: 'Who else handles your data',
      body: [
        'Quarry Studio uses these services to run. Each one only handles what it needs for its job:',
        {
          list: [
            'TikTok — receives the video, caption and settings you confirm, through TikTok\'s official Content Posting API, and handles "Connect TikTok".',
            'Google — handles "Sign in with Google".',
            'Vercel — hosts the website and keeps uploaded videos in a private Vercel Blob store.',
            'Neon — hosts the database with your account, connections and post records.',
            'GitHub — runs the publishing job that sends your confirmed posts to TikTok. It reads your video and token only while posting; its logs contain no personal data.',
            'Meta (Facebook and Instagram) — not offered to creators during the beta; Quarry Studio uses Meta only for the operator\'s own Pages. Meta can still send us a data deletion request (see below).',
          ],
        },
        'We share nothing with anyone else, except if the law requires it.',
      ],
    },
    {
      id: 'storage',
      title: 'Where it is stored and how it is protected',
      body: [
        'Account data and post records live in a Neon Postgres database. Uploaded videos live in a private Vercel Blob store that only Quarry Studio can read. These providers may keep data on servers outside your country.',
        'TikTok tokens are encrypted with AES-256-GCM before they are saved, and each one is bound to its own account record. All traffic uses HTTPS, and sign-in cookies cannot be read by scripts on the page.',
      ],
    },
    {
      id: 'retention',
      title: 'How long we keep it',
      body: [
        {
          list: [
            'Uploaded videos: deleted right after the last post that uses them is finished (posted, failed or cancelled); anything left over is removed within 24 hours. A video you never schedule is deleted 3 days after upload.',
            'TikTok tokens and profile: until you disconnect TikTok or delete your account.',
            'Account, captions, settings and post records: while your account exists, so you can see your history.',
            'Sign-in sessions: 30 days, or until you sign out.',
            'Deletion requests: a confirmation code and dates only, with no personal data.',
          ],
        },
        'When you delete your account, everything above is deleted. This normally finishes within 24 hours and always within 30 days.',
      ],
    },
    {
      id: 'choices',
      title: 'Disconnecting and deleting',
      body: [
        'Disconnect TikTok at any time on your Accounts page in Quarry Studio. We ask TikTok to revoke our access, delete the tokens and cancel posts that have not gone out.',
        `You can also remove access from TikTok itself. ${TIKTOK_REVOKE} When TikTok tells us, we disconnect the account the same way.`,
        'Delete your whole account in Settings → Delete my account, or follow the steps on the [data deletion page](/data-deletion). Posts already published on TikTok stay on TikTok; delete them in the TikTok app.',
      ],
    },
    {
      id: 'meta',
      title: 'Facebook data deletion requests',
      body: [
        `If you remove Quarry Studio in your Facebook settings, Meta sends a deletion request to ${SVC_SITE_URL}/api/svc/meta/data-deletion. We delete any Facebook or Instagram data linked to you and give Meta a confirmation code. You can look the code up at ${SVC_SITE_URL}/data-deletion/status/<code>.`,
      ],
    },
    {
      id: 'children',
      title: 'Children',
      body: ['Quarry Studio is not for children. You must be at least 18 years old to use it.'],
    },
    {
      id: 'rights',
      title: 'Your rights',
      body: [
        `You can ask for a copy of your data, ask us to correct it, or ask us to delete it. Email ${contact} from the address you sign in with. We answer within 30 days.`,
      ],
    },
    {
      id: 'changes',
      title: 'Changes to this policy',
      body: [
        `This is version ${SVC_LEGAL_VERSION}, in effect from ${op.effectiveDate}. If we change it in a way that matters, we update the date here and ask you to accept the new version the next time you sign in.`,
      ],
    },
    {
      id: 'contact',
      title: 'Contact',
      body: [`Questions about privacy: ${contact}.`],
    },
  ];
}

/* ---------------------------------- terms --------------------------------- */

export function termsSections(op) {
  const contact = op.contactText;
  const law = op.governingLaw
    ? `These terms are governed by the laws of ${op.governingLaw}, unless the law where you live gives you rights that cannot be taken away.`
    : 'These terms are governed by the laws of the place where the operator lives, unless the law where you live gives you rights that cannot be taken away.';
  return [
    {
      id: 'about',
      title: 'About these terms',
      body: [
        `${op.description} The operator of Quarry Studio is this private person, not a company.`,
        'By signing up or using Quarry Studio you agree to these terms and to the [Privacy Policy](/privacy). If you do not agree, do not use Quarry Studio.',
      ],
    },
    {
      id: 'beta',
      title: 'A free beta',
      body: [
        'Quarry Studio is a free public beta. It is free to use: there are no paid plans, no payments and no ads. It is provided "as is": features can change, break or stop, and the service may end. We will try to warn you first.',
        {
          list: [
            'TikTok only. Facebook and Instagram are not available to creators in the beta.',
            'The beta has room for 50 creators. After that, new sign-ups join a waitlist.',
            `${SVC_BETA_BANNER} Until then TikTok also allows only private TikTok accounts and a few users a day. Public posting starts after TikTok approves and audits the app.`,
            'Videos: MP4 or MOV, up to 100 MB, up to 10 minutes and no longer than your TikTok account allows.',
            'Uploaded videos are deleted right after they are posted. A video you never schedule is deleted 3 days after upload. Keep your own copy.',
            'Video storage is shared by all beta creators and kept small. When it is full, new uploads and previews have to wait until space frees up; posts already scheduled still go out.',
            'Up to 10 videos waiting at a time, 30 uploads per 30 days, and 5 TikTok posts per account per day.',
            'Scheduled posts go out within about 20 minutes of the time you pick.',
          ],
        },
      ],
    },
    {
      id: 'account',
      title: 'Your account',
      body: [
        'You sign in with your Google account. You must be at least 18. One account per person. Keep your Google account secure and sign out on shared computers. You are responsible for what is done with your account.',
      ],
    },
    {
      id: 'tiktok',
      title: 'Connecting TikTok',
      body: [
        'Connect only TikTok accounts you own. Posting to accounts you do not own is not allowed. A TikTok account can be connected to one Quarry Studio account at a time.',
        'Your posts must follow TikTok\'s Terms of Service, Community Guidelines, Music Usage Confirmation and, for paid partnerships, the Branded Content Policy.',
      ],
    },
    {
      id: 'content',
      title: 'Your content',
      body: [
        'You own the videos and captions you upload. You confirm that you have all the rights needed to post them, including for any music, footage, people and brands in them.',
        'You let Quarry Studio store, process and send your content to TikTok only to do what you ask. This permission ends when the content is deleted.',
      ],
    },
    {
      id: 'acceptable-use',
      title: 'What you may not do',
      body: [
        {
          list: [
            'post anything unlawful, or anything that infringes someone else\'s copyright, trademark, privacy or other rights',
            'post sexual content involving minors, hate, harassment, threats, scams or spam',
            'connect or post to accounts you do not own',
            'try to get around the beta limits, sign up many accounts, or overload the service',
            'try to access other people\'s data, attack the service, or copy it with bots or scrapers',
          ],
        },
        'We do not scan your videos. If someone reports a problem, we look into it.',
      ],
    },
    {
      id: 'posting',
      title: 'Every post is your decision',
      body: [
        'Nothing is sent to TikTok until you press Post now or Schedule on the post screen. You choose who can see the post (there is no default), whether comments, Duet and Stitch are allowed, and whether to label it as promotional, branded or AI-generated.',
        'For a scheduled post, Quarry Studio checks your TikTok settings again at posting time. If they have changed so that your choices no longer fit, nothing is posted and the post waits for you to confirm again.',
        'TikTok decides whether a post is accepted and how it is shown. TikTok can take a few minutes to process a post.',
      ],
    },
    {
      id: 'suspension',
      title: 'Suspension and ending',
      body: [
        'We may suspend or close an account that breaks these terms or puts the service or other people at risk. A suspended account cannot upload or post, and its waiting posts are held.',
        'You can stop using Quarry Studio and [delete your account](/data-deletion) at any time.',
      ],
    },
    {
      id: 'warranty',
      title: 'No guarantee',
      body: [
        'Quarry Studio is free and comes with no guarantee that it will work, be available, or post at an exact time. As far as the law allows, the operator is not liable for lost posts, lost content, missed times, account actions taken by TikTok, or any indirect loss. Keep your own copies of your videos.',
      ],
    },
    {
      id: 'third-party',
      title: 'TikTok, Google and other services',
      body: [
        'Quarry Studio is not affiliated with, endorsed by or sponsored by TikTok, Google or Meta. Their own terms apply when you use their services through Quarry Studio.',
      ],
    },
    {
      id: 'changes',
      title: 'Changes to these terms',
      body: [
        `This is version ${SVC_LEGAL_VERSION}, in effect from ${op.effectiveDate}. If we change these terms in a way that matters, we update the date here and ask you to accept the new version the next time you sign in.`,
      ],
    },
    { id: 'law', title: 'Governing law', body: [law] },
    { id: 'contact', title: 'Contact', body: [`Questions about these terms: ${contact}.`] },
  ];
}

/* ------------------------------ data deletion ------------------------------ */

export function deletionSections(op) {
  const contact = op.contactText;
  return [
    {
      id: 'in-app',
      title: 'Delete everything from inside Quarry Studio',
      body: [
        {
          list: [
            'Sign in at [Quarry Studio](/app/sign-in) with Google.',
            'Open Settings and press Delete my account.',
            'Type DELETE to confirm.',
          ],
        },
        'You are signed out at once. We then revoke TikTok\'s access, delete your connected accounts and tokens, cancel posts that have not gone out, and delete your videos, captions, post records and account. This normally finishes within 24 hours and always within 30 days. You get a confirmation code.',
      ],
    },
    {
      id: 'disconnect',
      title: 'Only disconnect TikTok',
      body: [
        'On your Accounts page in Quarry Studio, press Disconnect next to the TikTok account. We revoke access, delete its tokens and cancel its waiting posts.',
        `Or remove access from TikTok itself. ${TIKTOK_REVOKE} TikTok tells us, and we disconnect the account the same way.`,
      ],
    },
    {
      id: 'email',
      title: 'Ask by email',
      body: [
        `Can't sign in? Email ${contact} from the Google address you used, with the subject "Delete my data". We reply with a confirmation code and finish within 30 days.`,
      ],
    },
    {
      id: 'facebook',
      title: 'Requests from Facebook',
      body: [
        'If you remove Quarry Studio in your Facebook settings (Settings & privacy → Settings → Apps and websites), Meta sends us a deletion request. We delete any Facebook or Instagram data linked to you, and Meta shows you a confirmation code and a link to check it.',
      ],
    },
    {
      id: 'what-stays',
      title: 'What is not deleted',
      body: [
        {
          list: [
            'Posts already published stay on TikTok. Delete them in the TikTok app.',
            'A deletion record: the confirmation code and dates only, with no personal data.',
          ],
        },
      ],
    },
    {
      id: 'status',
      title: 'Check a request',
      body: [
        `Open ${SVC_SITE_URL}/data-deletion/status/<your code>, or email ${contact} with the code.`,
      ],
    },
  ];
}
