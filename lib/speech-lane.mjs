// Which channels make speech Shorts from scratch (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS9, DS11).
// Such a Short has no facts to check, so it runs beside the long-video lane exactly like clip Shorts: it never waits
// for approval and never takes the long script's place. The template DATA decides, never a channel name.
import fs from 'node:fs';
import path from 'node:path';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { hasSpeechShorts, isSpeechTemplate } from './speech-reel.mjs';
import { hasQuietShorts, isQuietTemplate } from './quiet-plan.mjs';
import { hasSimpleShorts, isSimpleTemplate } from './simple-plan.mjs';
import { hasPageShorts, isPageTemplate } from './page-plan.mjs';
import { hasCompassShorts, isCompassTemplate } from './compass-plan.mjs';
import { hasUrduShorts } from './urdu-script.mjs';

// read from the folder the run works in, as lib/brand-resolve.mjs does
const registryFile = () => path.resolve('yt-mcp', 'studio-channels.json');
/** The channel's template as the panel last saved it. */
export function savedTemplateId(slug, file = registryFile()) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')).channels.find((c) => c?.slug === slug)?.kit?.templateId || null; } catch { return null; }
}
/** The look of the channel's made-from-scratch Shorts: 'speech', 'quiet' (docs/superpowers/specs/2026-12-29-quiet-shorts.md), 'simple' (2026-12-29-simple-explainer-template.md), 'urdu' (2026-12-29-urdu-psychology-template.md), 'page' (2026-12-29-money-page-template.md), 'compass' (2026-12-29-compass-drawings-template.md) or null. */
export function ownShortsLook({ slug, shortsSource, templateId = null, file = registryFile(), registry = REGISTRY_META }) {
  if (shortsSource === 'clips' || shortsSource === 'external-episodic') return null;
  const meta = registry[templateId || savedTemplateId(slug, file)];
  return hasSpeechShorts(meta) ? 'speech' : hasQuietShorts(meta) ? 'quiet' : hasSimpleShorts(meta) ? 'simple' : hasUrduShorts(meta) ? 'urdu' : hasPageShorts(meta) ? 'page' : hasCompassShorts(meta) ? 'compass' : null;
}
export const ownSpeechShorts = (o) => ownShortsLook(o) !== null;
/** The speech style's backup voice reads on the runner itself: its model must be there (setup-render). */
export const needsLocalVoice = (slug, file = registryFile()) => { const t = REGISTRY_META[savedTemplateId(slug, file)]; return isSpeechTemplate(t) || isQuietTemplate(t) || isSimpleTemplate(t) || isPageTemplate(t) || isCompassTemplate(t); };
/** CD10: Manim is installed only in a run whose template draws with it. A template id or file wins (dry run), else the channel's saved template. */
export function needsManim({ slug = '', template = '', file = registryFile() } = {}) {
  let t = REGISTRY_META[template || savedTemplateId(slug, file)]; if (!t && template) { try { t = JSON.parse(fs.readFileSync(template, 'utf8')); } catch { t = null; } }
  return isCompassTemplate(t) || hasCompassShorts(t);
}
