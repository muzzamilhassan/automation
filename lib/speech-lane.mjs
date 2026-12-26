// Which channels make speech Shorts from scratch (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS9, DS11).
// Such a Short has no facts to check, so it runs beside the long-video lane exactly like clip Shorts: it never waits
// for approval and never takes the long script's place. The template DATA decides, never a channel name.
import fs from 'node:fs';
import path from 'node:path';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { hasSpeechShorts, isSpeechTemplate } from './speech-reel.mjs';

const FILE = path.resolve(import.meta.dirname, '..', 'yt-mcp', 'studio-channels.json');
/** The channel's template as the panel last saved it. */
export function savedTemplateId(slug, file = FILE) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')).channels.find((c) => c?.slug === slug)?.kit?.templateId || null; } catch { return null; }
}
export function ownSpeechShorts({ slug, shortsSource, templateId = null, file = FILE, registry = REGISTRY_META }) {
  if (shortsSource === 'clips' || shortsSource === 'external-episodic') return false;
  return hasSpeechShorts(registry[templateId || savedTemplateId(slug, file)]);
}
/** The speech style's backup voice reads on the runner itself: its model must be there (setup-render). */
export const needsLocalVoice = (slug, file = FILE) => isSpeechTemplate(REGISTRY_META[savedTemplateId(slug, file)]);
