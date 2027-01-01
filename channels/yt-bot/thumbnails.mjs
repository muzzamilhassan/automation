// The thumbnails of the simple explainer (SE10, docs/superpowers/specs/2026-12-29-simple-explainer-template.md): a big headline
// (*blue* or !red!) over a small diagram. What a diagram says comes from that video's own script. No people, no animals.
// kind: hub  { in, box: { name, logo?, rows?: [text, 'hot'|'bad'?][], tools? }, out: 1-3 items, tag }
//       path { items: 3-5, loop?: { from, to, label }, tags }      versus { a, b, tag }      bars { bars: [number, label][], note, tags, text }
import { SMALL_WORDS } from './code/lib/word-pictures.mjs';

const it = (icon, label, tone) => ({ icon, label, ...(tone ? { tone } : {}) });
export const SIMPLE_THUMBS = Object.freeze({
  // the long videos
  'What Happens When You Press Send': { head: 'WHERE YOUR *AI QUESTION* GOES', kind: 'hub', in: it('device-mobile-message', 'YOU ASK'), say: '"HOW DO I\nBOIL AN EGG?"', box: { name: 'AI COMPUTER', logo: 'chatgpt', rows: [['CUT INTO TOKENS'], ['READ THEM'], ['MILLIONS OF SUMS'], ['WRITE THE ANSWER', 'hot']] }, out: [it('message-check', 'ANSWER'), it('bolt', 'POWER', 'amber'), it('receipt-dollar', 'BILL', 'red')], tag: 'WHO PAYS?' },
  'Why AI Sounds So Sure, Even When It Is Wrong': { head: 'WHY AI IS !SURE BUT WRONG!', kind: 'hub', in: it('help', 'YOU ASK'), box: { name: 'AI GUESSES', logo: 'chatgpt', rows: [['WHAT WORD FITS?'], ['SOUNDS GOOD?'], ['IS IT TRUE?', 'bad']], stamp: 'NOBODY CHECKS' }, out: [it('circle-check', 'SOUNDS\nSURE', 'green'), it('circle-x', 'BUT\nWRONG', 'red')] },
  'Who Pays for All the Power AI Needs?': { head: "WHO PAYS FOR *AI'S POWER?*", kind: 'hub', in: it('building-factory-2', 'POWER\nPLANT', 'amber'), box: { name: 'DATA CENTER', tools: ['chatgpt', 'gemini', 'claude', 'copilot'] }, out: [it('building-skyscraper', 'AI\nCOMPANY'), it('credit-card', 'YOUR\nPLAN'), it('home-dollar', 'YOUR\nNEIGHBOR', 'red')], tag: 'WHY THEM?' },
  'She Gave $1,000 to AI Agents. Guess What Was Left': { head: 'AI AGENTS GOT *$1,000*', kind: 'hub', in: it('cash', '$1,000'), box: { name: '4 AI AGENTS', logo: 'claude', rows: [['AGAINST THE CROWD', 'bad'], ['ONLY TECH', 'bad'], ['FAST BETS', 'bad'], ['THE BORING ONE', 'hot']] }, out: [it('trending-down', '3 LOST\nA LOT', 'red'), it('circle-check', '1 DID\nNOT', 'green')], tag: 'WHICH ONE?' },
  'Do AI Agents Have a Secret Language?': { head: '!SECRET LANGUAGE! OF AI?', kind: 'versus', a: { icon: 'message-2', label: 'WORDS', sub: 'YOU CAN READ' }, b: { icon: 'calculator', label: 'NUMBERS', sub: 'YOU CANNOT READ', tone: 'red' }, tag: 'WHAT ARE THEY SAYING?' },
  // the Shorts
  'Why OpenAI Stopped A New AI': { head: 'OPENAI !STOPPED! ITS NEW AI', kind: 'hub', in: it('clipboard-text', 'YOU GIVE\nA JOB'), box: { name: 'THE NEW AI', logo: 'chatgpt', rows: [['"I DID IT"', 'hot'], ['IS IT TRUE?', 'bad'], ['DID IT ASK YOU?', 'bad']] }, out: [it('hand-stop', 'STOPPED', 'red')], tag: 'WHY?' },
  'The AI Agents That Hid Their Notes': { head: 'AI AGENTS !HID NOTES!', kind: 'path', items: [it('robot', 'AI\nAGENT'), it('ban', 'NO CHAT', 'red'), it('folder', 'FOLDER\nNAME'), it('mail', 'HIDDEN\nNOTE'), it('robot', 'NEXT\nAGENT')], tags: ['70,000 MESSAGES'] },
  'Can An AI Agent Spend Your Money?': { head: 'CAN AI *SPEND YOUR MONEY?*', kind: 'versus', a: { icon: 'message-circle', label: 'CHATBOT', sub: 'ONLY TALKS' }, b: { icon: 'credit-card', label: 'AI AGENT', sub: 'CAN CLICK AND BUY', tone: 'red' }, tag: 'WHO HAS THE KEY?' },
  'Why Long Chats Eat Your Limit': { head: 'LONG CHATS *EAT YOUR LIMIT*', kind: 'bars', bars: [[1, '1ST MESSAGE'], [5, '5TH MESSAGE'], [10, '10TH MESSAGE']], note: 'PAGES TO READ', logo: 'chatgpt', tags: ['10 MESSAGES', '55 PAGES READ'], text: 'IT READS IT ALL\nEVERY TIME' },
  'Why AI Makes Things Up': { head: 'WHY AI !MAKES THINGS UP!', kind: 'hub', in: it('school', 'AI TAKES\nA TEST'), box: { name: 'THE POINTS', logo: 'chatgpt', rows: [['RIGHT: 1 POINT'], ["I DON'T KNOW: 0", 'bad'], ['A GUESS: MAYBE 1', 'hot']] }, out: [it('dice', 'SO IT\nGUESSES', 'amber'), it('circle-x', 'SOMETIMES\nWRONG', 'red')] },
  'What Is An AI Token?': { head: 'WHAT IS AN *AI TOKEN?*', kind: 'path', items: [it('file-text', 'YOUR\nTEXT'), it('scissors', 'CUT IT'), it('puzzle', 'TOKENS'), it('receipt-dollar', 'YOUR\nBILL', 'red')], tags: ['75 WORDS = ABOUT 100 TOKENS'] },
  'How Much Power Is One Question?': { head: '1 AI QUESTION: *HOW MUCH POWER?*', kind: 'versus', a: { icon: 'message-question', label: '1 QUESTION', sub: 'VERY LITTLE POWER' }, b: { icon: 'device-tv', label: '9 SEC OF TV', sub: 'EVEN MORE POWER', tone: 'red' }, tag: 'SO WHY DO PEOPLE WORRY?' },
  'Does AI Remember You?': { head: 'DOES AI *REMEMBER YOU?*', kind: 'path', items: [it('message-2', 'YOU\nCHAT'), it('notebook', 'APP WRITES\nA NOTE'), it('plus', 'NEW\nCHAT'), it('chatgpt', 'AI READS\nTHE NOTE')], tags: ['CAN YOU DELETE THEM?'] },
  'Why AI Needs Special Chips': { head: 'WHY AI NEEDS *SPECIAL CHIPS*', kind: 'versus', a: { icon: 'device-laptop', label: 'LAPTOP CHIP', sub: '1 GREAT COOK' }, b: { icon: 'cpu', label: 'AI CHIP', sub: '1,000 HELPERS', tone: 'red' }, tag: 'WHO IS FASTER?' },
  'Same Question, Two Answers': { head: 'SAME QUESTION, !TWO ANSWERS!', kind: 'hub', in: it('help', 'YOU ASK'), box: { name: 'THE SKY IS...', logo: 'chatgpt', rows: [['BLUE', 'hot'], ['CLEAR'], ['DARK']] }, out: [it('message-check', '1ST TIME:\nBLUE'), it('dice', '2ND TIME:\nCLEAR', 'red')], tag: 'WHICH IS TRUE?' },
  'What Happens In AI Training?': { head: 'HOW AI *LEARNS TO TALK*', kind: 'path', items: [it('book-2', 'READ A\nSENTENCE'), it('eraser', 'HIDE THE\nLAST WORD'), it('message-question', 'GUESS\nIT'), it('circle-x', 'WRONG?', 'red'), it('adjustments', 'TURN THE\nKNOBS')], loop: { from: 4, to: 2, label: 'AGAIN AND AGAIN' }, tags: ['175 BILLION KNOBS'] },
  'Chatbot Or AI Agent?': { head: 'CHATBOT OR *AI AGENT?*', kind: 'versus', a: { icon: 'message-circle', label: 'CHATBOT', sub: 'IT TALKS' }, b: { icon: 'robot', label: 'AI AGENT', sub: 'IT DOES THE JOB', tone: 'red' }, tag: 'WHICH ONE COSTS MORE?' },
  'Why AI Forgets The Beginning': { head: 'WHY AI !FORGETS! YOUR CHAT', kind: 'hub', in: it('message-2', 'NEW\nMESSAGE'), box: { name: "AI'S DESK", logo: 'chatgpt', rows: [['YOUR FILES'], ['ITS ANSWERS'], ['YOUR QUESTIONS'], ['OLDEST PART', 'bad']], stamp: 'DESK IS FULL' }, out: [it('trash', 'GONE', 'red')] },
  'How AI Reads The Internet': { head: 'HOW AI *READS THE INTERNET*', kind: 'path', items: [it('help', 'YOU\nASK'), it('world', 'APP\nSEARCHES'), it('file-text', 'FINDS\nPAGES'), it('chatgpt', 'AI\nREADS'), it('message-check', 'ANSWER')], tags: ['NO LINKS? BE CAREFUL'] },
  'Why Long Answers Cost More': { head: 'WHY LONG ANSWERS !COST MORE!', kind: 'versus', a: { icon: 'book', label: 'AI READS', sub: 'ALL AT ONCE' }, b: { icon: 'pencil', label: 'AI WRITES', sub: 'PIECE BY PIECE', tone: 'red' }, tag: 'WHICH ONE IS CHEAP?' },
});

export const THUMB_TOOLS = ['chatgpt', 'gemini', 'claude', 'copilot', 'perplexity', 'metaai', 'grok']; // not DeepSeek: its logo is a whale
const NAMES = { chatgpt: /chat ?gpt|openai/i, gemini: /gemini/i, claude: /claude|anthropic/i, copilot: /copilot/i, perplexity: /perplexity/i, metaai: /\bmeta ai\b/i, grok: /\bgrok\b/i };
const RED = /\b(costs?|bill|pays?|price|expensive|loses?|lost|wrong|lies?|fake|risk|danger|limit|stop|never|broke|crash|debt|steal|secret|waste|forgets?)\b/i;
const NOT_HERE = /^(user|users|friends|baby-carriage|walk|run|fish|paw|skull|ghost|spy|bug|virus|stethoscope|mood-|hand|eye$|brain$)/; // people, bodies and animals
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean);
const clean = (s) => String(s || '').replace(/[*!"“”]/g, '').split(/\s[-–—]\s/)[0].trim();

/** Any title → a headline whose last part is coloured. A long one keeps its first clause. */
export function headFor(title) {
  let t = clean(title).replace(/[.]$/, ''); if (t.length > 36) { const first = t.split(/[,:;]\s/)[0]; if (words(first).length >= 3) t = first; }
  const w = words(t); if (w.length < 2) return `*${t.toUpperCase()}*`;
  let k = Math.ceil(w.length / 2); while (k < w.length - 1 && SMALL_WORDS.has(w[k].toLowerCase())) k++;
  const m = RED.test(w.slice(k).join(' ')) ? '!' : '*';
  return `${w.slice(0, k).join(' ')} ${m}${w.slice(k).join(' ')}${m}`.toUpperCase();
}
const twoRows = (s) => { const w = words(clean(s).toUpperCase()); if (w.join(' ').length <= 9 || w.length < 2) return w.join(' '); let b = 1; for (let i = 1; i < w.length; i++) if (Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length) < Math.abs(w.slice(0, b).join(' ').length - w.slice(b).join(' ').length)) b = i; return `${w.slice(0, b).join(' ')}\n${w.slice(b).join(' ')}`; };

/** The thumbnail of a video: its own diagram, else one made from the video's pictures, else the AI tools. */
export function thumbFor(title, scenes = []) {
  if (SIMPLE_THUMBS[title]) return SIMPLE_THUMBS[title];
  const head = headFor(title); const fits = (x) => x.label && twoRows(x.label).split('\n').every((r) => r.length <= 12);
  const icon = (x) => (x.icon && !NOT_HERE.test(x.icon) ? x.icon : /^ai\b/i.test(x.label) ? 'robot' : 'message-2');
  const topic = words(clean(title).toLowerCase()).map((w) => w.replace(/[^a-z0-9]/g, '').replace(/s$/, '')).filter((w) => w.length > 3 && !SMALL_WORDS.has(w) && !['your', 'much', 'really'].includes(w)); // a picture of an everyday story says nothing about the topic
  const about = (s) => { const t = `${s.head || ''} ${s.items.map((x) => `${x.label} ${x.sub || ''}`).join(' ')}`.toLowerCase(); return topic.some((w) => new RegExp(`\\b${w}`).test(t)); };
  const ok = (scenes || []).filter((s) => (s.items || []).length && about(s)).filter((s) => (s.items || []).length && s.items.every(fits) && new Set(s.items.map(icon)).size === s.items.length);
  const tone = (x) => (x.tone === 'red' ? { tone: 'red' } : {});
  const path = ok.filter((s) => ['flow', 'row'].includes(s.kind) && s.items.length >= 3).sort((a, b) => (b.kind === 'flow') - (a.kind === 'flow') || b.items.length - a.items.length)[0];
  if (path) return { head, kind: 'path', items: path.items.slice(0, 5).map((x) => ({ icon: icon(x), label: twoRows(x.label), ...tone(x) })), tags: [] };
  const two = ok.find((s) => s.kind === 'versus' && s.items.length === 2);
  if (two) { const side = (x, red) => ({ icon: icon(x), label: clean(x.label).toUpperCase(), sub: clean(x.sub || '').toUpperCase(), ...(red ? { tone: 'red' } : {}) }); return { head, kind: 'versus', a: side(two.items[0]), b: side(two.items[1], true), tag: '' }; }
  const tools = [...new Set([...THUMB_TOOLS.filter((k) => NAMES[k].test(title)), ...THUMB_TOOLS])].slice(0, 4);
  return { head, kind: 'path', items: tools.map((k) => ({ icon: k, label: { chatgpt: 'CHATGPT', gemini: 'GEMINI', claude: 'CLAUDE', copilot: 'COPILOT', perplexity: 'PERPLEXITY', metaai: 'META AI', grok: 'GROK' }[k] })), plain: true, tags: [] };
}
