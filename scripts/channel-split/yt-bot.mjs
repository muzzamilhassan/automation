// What is fixed for Behind The AI Bill: the simple explainer look for the long video and for its own Shorts, one voice, no music,
// no own Facebook page in the old cross-poster (Facebook and Instagram go through lib/social/, like today).
import fs from 'node:fs';
import * as acorn from 'acorn';

const KEEP = ['simple-explainer'];
/** Of a data file only the entries this channel needs; text stays as it was. */
function onlyEntries(text, name, ok) {
  const ast = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
  const d = ast.body.flatMap((n) => (n.declaration?.declarations || n.declarations || [])).find((x) => x.id.name === name);
  const init = d.init.type === 'CallExpression' ? d.init.arguments[0] : d.init; const items = init.properties || init.elements;
  const key = (n) => (init.properties ? String(n.key.value ?? n.key.name) : String((n.properties || []).find((p) => (p.key.name ?? p.key.value) === 'id')?.value.value));
  const stay = items.filter((n) => ok(key(n))); if (!stay.length) throw new Error(`${name}: nothing left`);
  const br = init.properties ? ['{', '}'] : ['[', ']'];
  return `${text.slice(0, init.start)}${br[0]}\n${stay.map((n) => `  ${text.slice(n.start, n.end)},\n`).join('')}${br[1]}${text.slice(init.end)}`;
}
const REPO = "path.resolve(import.meta.dirname, '../../../..')"; // lib/ inside channels/yt-bot/code/ → the repository: settings, state and keys stay there

export default {
  entries: ['channel-pipeline.mjs', 'explainer/simple-render.mjs', 'explainer/remotion/simple/index.tsx'],
  facts: {
    names: { PLATFORMS_PAUSED: true },
    calls: {
      isSimpleTemplate: true, hasSimpleShorts: true, ownShortsLook: 'simple',
      isQuietTemplate: false, hasQuietShorts: false, isPageTemplate: false, hasPageShorts: false, isCompassTemplate: false, hasCompassShorts: false,
      isUrduTemplate: false, hasUrduShorts: false, isSpeechTemplate: false, hasSpeechShorts: false, docRenderOf: 'diagram', ownSpeechShorts: true, needsLocalVoice: true, needsManim: false,
      isSimpleShort: true, findUrduShort: null, isCompassShort: false, isPageShort: false, isQuietShort: false, isSpeechScript: false,
    },
    equals: [[/^own\.dir$/, null], [/^pres\.style$/, 'simple'], [/^b\.shortsSource$/, 'generated'], [/^b\.musicFeels$/, null], [/^APPROVED_MUSIC\[slug\]$/, null], [/^b\.humanToneEdit$/, 'off'], [/^thumbDesign\??\.photo$/, null]],
    never: [[/layout$/, ['speech', 'urdu', 'page', 'compass', 'quiet']]],
  },
  replace: {
    'studio/lib/template-registry.data.js': (t) => onlyEntries(t, 'REGISTRY_META', (k) => KEEP.includes(k)),
    'studio/lib/templates-catalog.js': (t) => onlyEntries(t, 'TEMPLATES_DATA', (k) => k === 'documentary-frames'),
  },
  patch: {
    'channel-pipeline.mjs': [["// A channel switched to its own code (lib/own-code.mjs): this file only opens the door, the channel's own job does the day.\nconst own = (await import('./lib/own-code.mjs')).codeOf(slug);\n", '']],
    'yt-deepdive.mjs': [
      ["const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\\/([A-Za-z]:)/, '$1'));", "const HERE = path.resolve(import.meta.dirname, '../../..'); // the repository"],
      // no other look in this folder: when the drawing fails nothing is published and the script waits for the next try
      ["if (isCompassTemplate(sbMeta)) { // CD9: nothing half made and no other look; an approved script stays approved", "if (true) { // nothing half made and no other look; an approved script stays approved"],
      ["console.error(`[compass] FAILED", "console.error(`[simple] FAILED"],
      ["...(visuals || (await renderStorybookVisuals(script, pres))),", "...visuals,"],
      ["pickMusic: (mood, o) => pickApprovedTrack(APPROVED_MUSIC[slug] || [], mood, o),", ''], // voice only
      ["if (GENERATE_ONLY) {\n  try {\n    const { shadowStoryPlan }", "if (false) {\n  try {\n    const { shadowStoryPlan }"], // a trial plan that never changed a video
    ],
    'lib/held-retry.mjs': [["import { DEFAULT_BUSY_FAILS } from './story-plan-shadow.mjs';", 'const DEFAULT_BUSY_FAILS = 3;']],
    'lib/env.mjs': [['path.dirname(path.dirname(fileURLToPath(import.meta.url)))', REPO]],
    'lib/ffmpeg.mjs': [['path.dirname(path.dirname(fileURLToPath(import.meta.url)))', REPO]],
    'lib/registry.mjs': [['path.dirname(path.dirname(fileURLToPath(import.meta.url)))', REPO]],
    'lib/channel-files.mjs': [["path.resolve(import.meta.dirname, '..')", REPO]],
    'lib/topic-pick.mjs': [["path.resolve(import.meta.dirname, '..', 'yt-brands', 'topic-research.json')", "path.resolve(import.meta.dirname, '../../../..', 'yt-brands', 'topic-research.json')"]],
    'lib/voice-profile.mjs': [["path.resolve(HERE, 'brands.json')", "path.resolve(HERE, '../../../../lib/brands.json')"], ["path.resolve(HERE, '..', 'yt-mcp', 'studio-channels.json')", "path.resolve(HERE, '../../../../yt-mcp/studio-channels.json')"]],
    'studio/lib/ntfy-alert.mjs': [["new URL('../../yt-mcp/studio-channels.json', import.meta.url)", "new URL('../../../../../yt-mcp/studio-channels.json', import.meta.url)"]],
    'youtube-engine.mjs': [["path.join(path.dirname(fileURLToPath(import.meta.url)), 'yt-mcp', 'studio-channels.json')", "path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../yt-mcp/studio-channels.json')"]],
  },
  /** started scripts run from this folder; the working folder stays the repository */
  starts: { 'yt-daily.mjs': [["spawnSync('node', ['yt-deepdive.mjs', slug,", "spawnSync('node', [path.join(import.meta.dirname, 'yt-deepdive.mjs'), slug,"]],
    'channel-pipeline.mjs': [["spawnSync('node', [script, ...args]", "spawnSync('node', [path.join(import.meta.dirname, script), ...args]"]] },
  assets: ['explainer/package.json', 'explainer/package-lock.json', 'explainer/remotion/word-icons.json', 'explainer/remotion/TABLER-ICONS-LICENSE.txt', 'explainer/public/tools/',
    ...['EBGaramond.ttf', 'EBGaramond-Italic.ttf', 'Inter.ttf', 'jetbrains-mono.ttf', 'archivo-var.woff2'].map((f) => `explainer/public/fonts/${f}`), 'lib/data/'],
};
