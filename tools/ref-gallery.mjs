// Build the evidence gallery from the extracted key frames.
//   node tools/ref-gallery.mjs <refDir> <outHtml>
import fs from 'node:fs';
import path from 'node:path';

const refDir = process.argv[2];
const outHtml = process.argv[3];
if (!refDir || !outHtml) { console.error('usage: node tools/ref-gallery.mjs <refDir> <outHtml>'); process.exit(1); }

const CHAPTERS = [
  [0, 'Introduction: what happens after you press Place Order'], [267, 'Module 1: How the application is built'],
  [322, 'Hexagonal architecture'], [541, 'Ports and adapters'], [784, 'The modular monolith'],
  [994, 'Microservices and when they are worth it'], [1188, 'Module 1 recap'],
  [1286, 'Module 2: How services are reached and how they talk'], [1353, 'API gateway'],
  [1592, 'API aggregation and Backend for Frontend (BFF)'], [1818, 'Rate limiting and the token bucket'],
  [2046, 'Synchronous calls vs event-driven communication'], [2273, 'Publish and subscribe (Pub/Sub)'],
  [2498, 'Choosing between a call and an event'], [2719, 'Module 2 recap'],
  [2854, 'Module 3: Making messages arrive safely'], [2911, 'The dual-write problem'],
  [3123, 'Transactional outbox'], [3347, 'Queue-based load leveling'], [3552, 'Competing consumers'],
  [3789, 'Idempotency and idempotency keys'], [4035, 'Poison messages and dead letter queues'],
  [4260, 'Module 3 recap'], [4394, 'Module 4: When a service stops answering'], [4450, 'Timeouts'],
  [4664, 'Retries, backoff and jitter'], [4905, 'Circuit breaker'], [5113, 'Bulkheads'],
  [5318, 'Graceful degradation and fallbacks'], [5526, 'Observability, correlation IDs and tracing'],
  [5753, 'Module 4 recap'], [5887, 'Module 5: Data across many services'], [5950, 'Caching and cache-aside'],
  [6159, 'Cache invalidation, TTL and stampedes'], [6402, 'Distributed transactions and the saga pattern'],
  [6639, 'Saga choreography vs orchestration'], [6865, 'CQRS and event sourcing'],
  [7100, 'One order through every pattern'], [7340, 'Module 5 recap'], [7475, 'Course recap and what to do next'],
];
const chapterOf = (t) => { let c = CHAPTERS[0][1]; for (const [s, name] of CHAPTERS) if (t >= s) c = name; return c; };

// what I actually observed in each frame (from the contact sheets)
const NOTES = {
  0: 'Opening frame. Pure white, empty. Nothing on screen yet.',
  1.4: 'First headline word "System" fading in. Diagram nodes appear faint behind it.',
  3: 'Headline complete: "System Design Architecture Patterns" (last word purple). Architecture diagram built node by node: Web shop / Call app → API gateway → Orders, Payments, Inventory → three databases.',
  5: 'Diagram settled; legend chips appear at the bottom: API gateway, Microservices, Database per service.',
  9: 'Hard cut. New kicker "Something you\'ve done many times" (purple, underlined) + browser mockup of a product page.',
  12.5: 'Checkout mockup: order summary, delivery, "Placing order" button.',
  15: 'Same mockup resolved into the "Thank you!" confirmation state — a state change inside one mockup, not a new scene.',
  18: 'New scene kicker "One simple step, a lot happens". Only a black pill "Place order" with a tiny "ONE STEP" label above it. Enormous negative space.',
  22: 'A trunk line is drawn from the pill to the right; nothing else on screen.',
  26: 'First child card lands: "Check stock" with a green icon, a real product thumbnail and a "12 IN STOCK" badge.',
  30: 'All five child cards built: Check stock (green), Charge the card (blue), Save the order (purple), Send an email (pink), Pack the box (orange).',
  36: '"Different machines, different teams": five service pills in a row, each with its own accent colour.',
  45: '"So what happens then?" + a transaction card with a red "Charged twice" row — red is used only for the fault.',
  54: '"This is called system design" over a 2000→2025 timeline.',
  63: '"What you decide": the CxB Shop node fanning out to five coloured service chips.',
  90: '"The proven answers": red problems on the left connected to green pattern pills on the right (Idempotency key, Transactional outbox, Circuit breaker).',
  120: '"Most courses teach a list" with a slide-deck mockup that is still filling in — evidence of build-up animation.',
  180: '"Every pattern costs something": a table mockup (users, orders) plus a callout "An extra table, an extra service".',
  240: '"The course modules": horizontal module map, chips for each module, split into Requests / Events / Failures / Data.',
  322: 'Module 1 divider: "01 CxB Shop starts small" — a numbered module chip and a cut-down app mockup.',
  380: '"Ports and adapters in code": light-theme code editor with an interface extraction above, Postgres adapter below.',
  500: '"The six sides": hexagon hub-and-spoke with six coloured icon nodes around a purple "Core".',
  600: '"Write the need as an interface": hexagon on the left, interface stub on the right.',
  700: '"Adapters depend on the core": core/adapter dependency diagram with a two-way arrow.',
  800: '"Next: how big?": inside vs next-question split.',
  900: '"The mobile team wants GraphQL": phone card, GraphQL snippet, and a chat bubble with an emoji.',
  1000: '"A second gain" — synchronous vs asynchronous rows.',
  1100: '"Every call into an event": four rows (price, stock, charge, send email) each with Call/Event chips.',
  1200: '"That\'s the end of Module 2" — two large plain cards.',
  1300: '"One question to choose": a "?" node branching to "A call" (blue) and "An event" (pink).',
  1400: 'Module 3 divider: "03 Making messages arrive safely".',
  1500: '"Log tailing: less delay, more setup" — two-column green/orange gain/loss cards around a purple "Log tailer" node.',
  1600: '"CxB Shop\'s biggest sale of the year" — app mockup with a product image only starting to appear.',
  1700: '"The shop\'s order-placed events" — order service → message broker → inventory service.',
  1800: '"The queue didn\'t make it faster" — chart of request volume with an annotated queue window.',
  1900: '"In the cloud, it happens on its own" — queue depth curve plus green bar chart and three green benefit cards.',
  2000: '"A dead letter queue is an inbox" — a realistic email inbox mockup with avatar and message rows.',
  2100: '"That\'s module three" — five numbered recap chips connected by a thin line.',
  2200: 'Module 4 divider: "04 Handling Service Failures".',
  2300: '"Every call needs a timeout" — client service to three services, one link red with a "timeout 2 s" note.',
  2400: '"The payment call failed" — payment card plus a call timeline with a red failed step.',
  2500: '"Jitter fixes that" — bar chart of 48 ms values with red "retry" dots and a label.',
  2800: '"Fail fast" — circuit-breaker state machine: Closed → Open → Half-open, plus two side cards.',
  3100: '"Every pattern adds code" — light-theme code snippet with one highlighted line.',
  3400: '"Idempotency: rejected duplicates" — order request card, a big numeral "3", and dashed result boxes.',
  3800: '"Where duplicates come from" — small stacked cards with a lot of white space.',
  4200: '"That\'s module three" style recap — numbered chips row.',
  4600: '"Every call needs a timeout" region — node diagram with a red segment.',
  5000: '"The two sides of scale" style card pair — measured in the Module 4 region.',
  5400: '"When services fail" — a hazy, half-faded product card, again showing build-up.',
  5800: '"Module 04 recap" — phone mockup with highlighted product and purple button.',
  6200: '"A cache miss": product card → product service → cache/database decision with numbered steps.',
  6600: '"Each service owns its database" — four services each with their own DB, linked downward.',
  7000: '"The whole flow in one place" — stacked cards summarising the flow.',
  7300: '"One order, one saga" — four service cards with step badges.'
};

const files = fs.readdirSync(path.join(refDir, 'keys')).filter((f) => f.endsWith('.jpg')).sort();
const rows = files.map((f) => {
  const t = Number(f.match(/k_(\d+)\.jpg/)[1]) / 10;
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(Math.floor(t % 60)).padStart(2, '0');
  return { f, t, label: `${mm}:${ss}`, chapter: chapterOf(t), note: NOTES[t] || '(frame captured for evidence; see chapter title)' };
});

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const html = `<!doctype html><meta charset="utf-8"><title>Cloud X Berry — System Design full course: visual evidence</title>
<style>
body{background:#0b0f14;color:#e7edf5;font:15px/1.55 ui-sans-serif,system-ui,Segoe UI,Arial;margin:0;padding:32px}
h1{font-size:24px;margin:0 0 6px}p.sub{color:#8fa3b8;margin:0 0 28px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:22px}
figure{margin:0;background:#121922;border:1px solid #1e2a36;border-radius:12px;overflow:hidden}
img{display:block;width:100%;height:auto;background:#fff}
figcaption{padding:12px 14px}
.t{font:600 13px ui-monospace,monospace;color:#7cf7cf}
.ch{color:#8fa3b8;font-size:12px;margin-top:2px;text-transform:uppercase;letter-spacing:.08em}
.n{margin-top:7px;font-size:13.5px;color:#cfdae6}
</style>
<h1>Cloud X Berry — “System Design Architecture Patterns Full Course in 2 Hours [FREE]”</h1>
<p class="sub">${rows.length} key frames · reference video id TnoW2ZrzUWI · collected ${new Date().toISOString().slice(0, 10)}</p>
<div class="grid">
${rows.map((r) => `<figure><img src="keys/${r.f}" alt="${r.label}"><figcaption><div class="t">${r.label}</div><div class="ch">${esc(r.chapter)}</div><div class="n">${esc(r.note)}</div></figcaption></figure>`).join('\n')}
</div>`;
fs.writeFileSync(outHtml, html);
console.log('wrote', outHtml, rows.length, 'frames');
