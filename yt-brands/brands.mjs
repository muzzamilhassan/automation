// YouTube channel brand kits — same shape as YT_BRANDS in
// youtube-engine.mjs, plus channel-specific fields (handle, voice, slots,
// description, themeBank) that the flow, banner generator, and branding
// pusher all read.
//
// Niche/CPM basis (2026, US-audience): finance $30-50, insurance ~$38,
// legal/tax $15-35, B2B/business $15-35, AI/tech $8-20, health $10-18.
// All channels: English, channel country US, US-primetime slots (ET).
// Voices: Edge TTS, one distinct voice per channel.

export const COUNTRY = 'US';

export const BRANDS = [
  {
    slug: 'quotequarry',
    label: 'STRONGER BY MORNING',
    handle: '@strongerbymorning',
    niche: 'Timeless wisdom, self-mastery & human psychology',
    cpmTier: 'main channel',
    accent: '#F5E31C', bg: '#0A0A0A', ink: '#FFFFFF',
    eyebrow: 'MOTIVATIONAL SPEECHES',
    tagline: 'Speeches that get you back up.',
    keyword: 'timeless wisdom', kwShort: 'daily wisdom', theme: 'Wisdom',
    niches: [
      'human psychology & respect',
      'power of silence & solitude',
      'dark psychology defense',
      'samurai mindset & musashi',
      'emotional detachment',
      'stoic rules for modern life'
    ],
    authority: 'Timeless Wisdom',
    tags: ['timeless wisdom', 'human psychology', 'self respect', 'power of silence', 'mental strength', 'stoicism', 'philosophy', 'mindset', 'self mastery', 'boundaries'],
    musicFeels: ['epic', 'inspir', 'heroic'],
    voice: 'am_michael',
    // 10-05 CADENCE: 1 short/day (best ET-prime slot only) + 1 doc/week.
    // Sunday is the network break day. research/upload-cadence-research-2026-10-05.md
    slots: ['22:35'], longSlot: '14:30', docDay: 'Tue',
    active: true,
  },
  {
    slug: 'investors-compass',
    label: "INVESTOR'S COMPASS",
    handle: '@investorscompasshq', active: true,
    niche: 'Investing psychology & market wisdom',
    cpmTier: '$30-50 (finance #1 niche)',
    accent: '#E8C15A', bg: '#0A1128', ink: '#F2EEE3',
    eyebrow: 'MARKET WISDOM // INVESTOR\'S COMPASS',
    tagline: 'Conviction over panic.',
    keyword: 'investing wisdom', kwShort: 'investing wisdom', theme: 'Investing',
    niches: [
      'warren buffett rules',
      'market crashes & history',
      'compounding secrets',
      'investing psychology',
      'risk management',
      'value investing'
    ],
    authority: 'Market Wisdom',
    tags: ['investing', 'stock market', 'warren buffett', 'financial education', 'money mindset', 'compounding', 'value investing', 'market psychology', 'wealth building', 'finance', 'investment strategy', 'stock market for beginners'],
    voice: 'bm_george',
    musicFeels: ['calming', 'inspir', 'mystical'], // premium, calm-confident market wisdom
    slots: ['23:35'], longSlot: '21:30', docDay: 'Wed', // long: 5:30p ET
    description: 'Investing wisdom and stock market psychology in 60 seconds. Timeless principles from Buffett, Munger and Bogle — patience, compounding, and buying fear instead of selling it. New Shorts daily. Build conviction, not panic. Subscribe for daily investing wisdom.',
    script: { targetSeconds: 32, points: 4, lineWords: '9-12', titleStyle: 'authority + market-story', titleExamples: '"Rule #1 Warren Buffett Never Breaks", "The Day the Market Lost $1 Trillion"' }
  },
  {
    slug: 'money-rulebook',
    label: 'THE MONEY RULEBOOK',
    handle: '@themoneyrulebook-p4y', active: true,
    niche: 'Personal finance rules & money habits',
    cpmTier: '$25-45 (personal finance)',
    accent: '#3DDC97', bg: '#101314', ink: '#EAF6EF',
    eyebrow: 'MONEY RULES // THE MONEY RULEBOOK',
    tagline: 'Rules beat motivation.',
    keyword: 'money rules', kwShort: 'money rules', theme: 'Money',
    niches: [
      'silent money habits',
      'frugal living rules',
      'debt snowball stories',
      'budgeting psychology',
      'first $100k blueprint',
      'assets vs liabilities'
    ],
    authority: 'Money Rules',
    tags: ['personal finance', 'money tips', 'saving money', 'financial freedom', 'budgeting', 'wealth habits', 'money management', 'financial literacy', 'pay yourself first', 'money mindset', 'financial planning', 'build wealth'],
    voice: 'bm_daniel',
    musicFeels: ['bright', 'uplifting', 'grooving'], // clean, confident money-rules energy
    slots: ['00:05'], longSlot: '22:30', docDay: 'Thu', // long: 6:30p ET
    description: 'Money rules that quietly build wealth — one principle per Short. Pay yourself first, automate savings, kill lifestyle creep. Personal finance in 60 seconds, new rule every day. Subscribe and let the rules compound.',
    script: { targetSeconds: 32, points: 4, lineWords: '9-12', titleStyle: 'numbered money listicle with a $ figure', titleExamples: '"7 Money Habits That Quietly Make You Rich", "6 Rules for Your First $10,000"' }
  },
];

export const bySlug = Object.fromEntries(BRANDS.map(b => [b.slug, b]));
