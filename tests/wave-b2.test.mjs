// live fix wave B2 — AI kit draft, voice demo, thumbnails studio.
// Pure logic is imported; client components (with '@/' imports) are pinned
// by source scans that tolerate CRLF. EARS criteria live in
// docs/qa/live-fix-wave-b2-qa.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const WIZ = (f) => read(`studio/components/wizard/${f}`);

const EMPTY = { label: 'QA', niche: 'stoicism', subNiches: '', style: 'cinematic', voice: 'am_michael', eyebrow: '', tagline: '', tags: '', description: '' };
const DRAFT = {
  kit: {
    niches: ['Stoic Habits', 'power of silence'],
    description: 'Stoic wisdom in 60 seconds.',
    tags: ['stoic quotes, timeless wisdom', 'Stoic Quotes', 'x'],
    eyebrow: 'STOIC RULES',
    tagline: 'Calm wins.',
  },
  suggestion: { voice: 'bm_daniel', style: 'doc' },
};

/* ------------------------- T4-06: fill only empty ------------------------- */

/* ------------------------- wizard wiring (sources) ------------------------ */

test('T4-07: the kit route normalises tags on both paths and splits a comma niche', () => {
  const r = read('studio/app/api/channels/kit/route.js');
  assert.match(r, /import \{ normalizeTags \} from '@\/lib\/tag-normalize\.mjs'/);
  assert.match(r, /const tags = normalizeTags\(/);
  assert.match(r, /tags: normalizeTags\(llmDraft\.tags/);
  assert.match(r, /low\.split\(','\)/, 'a niche like "a, b" is split before suffixes are added');
});

test('P9: the kit route logs and audits the full Groq error detail (no key)', () => {
  const r = read('studio/app/api/channels/kit/route.js');
  assert.match(r, /console\.error\('\[kit-llm-draft\]'/);
  assert.match(r, /\.slice\(0, 300\)/, 'the audit note keeps Groq\'s message, not just "groq 400"');
  assert.doesNotMatch(r, /GROQ_API_KEY\}/, 'the key is never interpolated into text');
});

/* -------------------------- T4-12: voice demo ---------------------------- */

/* ------------------------- thumbnails studio ----------------------------- */

test('P14: defaults come from the selected channel — saved branding, then its own kit eyebrow', () => {
  const br = read('studio/app/api/thumbs/branding/route.js');
  assert.match(br, /kit: await kitDefaults\(slug\)/);
  assert.match(br, /entry\?\.kit\?\.eyebrow/);
});

