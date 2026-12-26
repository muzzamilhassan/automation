// Word by Word: which picture or action belongs to a spoken word (spec 2026-12-26-word-by-word-template.md).
// DATA only, no channel and no script in here. `PICTURES` are drawn in explainer/remotion/word-motion.tsx;
// every other id is an icon from explainer/remotion/word-icons.json (Tabler, MIT).
import fs from 'node:fs';

/** Pictures drawn by hand in the renderer. */
export const PICTURES = ['worker', 'people', 'crowd', 'boss', 'building', 'city', 'bank', 'house', 'factory', 'store', 'rack', 'datacenter', 'pylon', 'plant', 'coin', 'coins', 'cash', 'wallet', 'bill', 'paper', 'news', 'chart', 'bars', 'phone', 'laptop', 'chip', 'globe', 'box', 'clock', 'megaphone', 'meter', 'balance', 'signal'];
export const ICONS = Object.keys(JSON.parse(fs.readFileSync(new URL('../explainer/remotion/word-icons.json', import.meta.url), 'utf8')));

/** Actions on the picture that is already there. LINKS join it to the next picture. */
export const LINKS = ['flow', 'send', 'make', 'join'];
export const ACTS = ['up', 'down', 'cut', 'break', 'hide', 'show', 'shake', 'spin', 'hit', 'stop', 'start', 'hold', 'ok', 'focus', 'many', 'burn', 'leave', 'big', 'small'];

// "id: words" — base forms; plural, -ed and -ing endings are handled by lookUp()
const NOUNS = `
worker: worker employee labor labour job staffer operator technician engineer resident electrician contractor person user individual homeowner developer freelancer
people: staff team people consumer customer household investor shareholder competitor audience buyer family neighbor group stakeholder advertiser user participant contributor subscriber viewer agency community public founder expert official analyst banker lender manager ratepayer taxpayer borrower retiree partner client member participants
crowd: workforce crowd population society everyone everybody
boss: ceo boss executive founder chief professor chairman president economist chair leader landlord owner salesman
building: company firm corporation enterprise headquarters business office vendor supplier retailer startup rival manufacturer maker operator utility utilities institution tower developer giant hyperscaler organization brand
city: city town suburb downtown region area industry sector economy municipality metropolis community
bank: bank lender treasury fed wall-street government regulator institution
house: house home household mortgage rent neighborhood property
factory: factory manufacturing production industrial facility fabrication assembly foundry
store: store shop retail retailer checkout
rack: server rack hardware hyperscale storage
datacenter: datacenter data-center warehouse
pylon: grid electricity transmission voltage pylon high-voltage line-of-power utility-line
plant: plant generator turbine gas-plant emissions
coin: dollar cent penny price-tag tip
coins: money cash capital fund funding wealth fortune payout bonus dividend income salary wage pay compensation earnings
cash: cash revenue payment spending expenditure outlay purchase
wallet: wallet pocket paycheck budget purse
bill: bill invoice cost expense fee charge tariff receipt payroll rate
paper: document contract agreement report notice filing form paperwork policy law statement permit license order rule clause provision regulation bill-of-law amendment transcript order proposal
news: news headline press article newspaper announcement release
chart: stock share market price margin valuation growth demand yield portfolio curve trend stocks nasdaq index asset equity
bars: profit productivity output performance numbers figures data statistics result capacity savings gain return consumption usage workload utilization surplus
phone: phone app smartphone iphone mobile
laptop: laptop computer pc desktop software website screen program spreadsheet workstation
chip: chip gpu processor semiconductor silicon wafer computing compute cpu memory hbm nand accelerator
globe: world globe global international worldwide overseas foreign internet planet
box: product package goods box shipment supply inventory item component stock-item order-item
clock: hour minute second-of-time time overnight clock schedule deadline moment daily period era
megaphone: marketing advertising advert ad campaign announce announced
meter: meter kilowatt megawatt gigawatt watt twh kwh kw mw gw terawatt-hour power energy electric
balance: balance equilibrium trade-off fairness contrast comparison compare versus
signal: signal broadcast antenna message radio
bolt: spark surge-of-power voltage lightning
brain: ai intelligence brain mind superintelligence think mindset
robot: robot automation bot chatbot machine agent automated
cpu: algorithm hardware-chip
cloud: cloud
code: code coding script algorithmic
database: database dataset
network: network platform ecosystem infrastructure system
sitemap: structure architecture framework department pipeline workflow organization-chart hierarchy
binary-tree: model llm neural
language: language translation
wand: magic miracle generative generate
sparkles: innovation breakthrough new novel modern creative
rocket: boom launch startup-launch accelerate skyrocket
target: goal target objective aim focus strategic strategy mission
bulb: idea insight solution lesson lights light lamp
search: search research study survey analysis investigation examine evidence
eye: see look watch vision view stare witness notice-it visible transparent
trophy: winner win success advantage champion reward lead
flag: country nation national flag
map-pin: site location place destination hub spot texas california washington virginia ohio abilene local
map-pin: map state territory regional
route: path route journey road-to trajectory
road: road highway street corridor
truck: truck delivery logistics transport
ship: shipping port
car: car vehicle automobile
plane: flight airplane travel
droplet: water cooling liquid drought
flame: fire fuel gas burn heat fossil
snowflake: cool cold freeze frozen
sun: solar sunlight sun dawn morning
windmill: wind renewable
leaf: green clean environment environmental sustainable climate carbon nature
battery-charging: battery charge-up reserve backup
plug: plug outlet socket plugin consumption-plug
charging-pile: charger
gauge: speed efficiency efficient latency pace fast quick rapid limit pressure
temperature: temperature thermostat
shield-check: safety protection security protect secure insurance defense defence safeguard trust
alert-triangle: risk danger warning threat crisis hazard vulnerability problem trouble tension concern emergency alarm challenge strain
bomb: disaster catastrophe collapse-event
balloon: bubble hype inflate inflation inflated
lock: password secrecy
key: key access
door-exit: exit layoff termination severance resignation unemployment
door-enter: entry onboarding
user-plus: hire recruit hiring recruitment recruiting hired
user-minus: downsizing downsize firing fired redundancy
school: school training education skill student university learn upskill degree teacher
book: book story history chapter lesson-book guide textbook
file-text: text file prompt prose page
signature: signature deal sign commitment
gavel: court judge lawsuit legal legislation legislative regulatory compliance hearing enforcement
scale: justice fair
businessplan: plan investment venture investing invest asset-plan
report-money: accounting ledger finance financial economics economic fiscal monetary balance-sheet audit
receipt-tax: tax subsidy levy taxation
credit-card: debt credit loan subscription borrowing liability leverage lease mortgage-loan borrow interest
pig-money: savings-jar pension retirement
percentage: percentage percent proportion ratio
calculator: calculation math arithmetic calculate estimate projection forecast projected estimated
abacus: count counting tally
calendar: year month week quarter today tomorrow yesterday decade annual annually date season monthly weekly yearly
hourglass: wait delay patience future-time slow late remaining eventually temporary
question-mark: question mystery wonder unknown ask reason doubt uncertain unclear uncertainty curious
message-2: answer reply conversation chat feedback comment response explain explanation speech
messages: discussion debate collaboration communication
mail: email letter mail inbox
bell: notification alert reminder
video: video film episode documentary footage
photo: image picture photo illustration
music: music song sound tune
brush: art design artist
tool: tool equipment repair fix maintenance
hammer: construction labor-build builder
settings: process mechanism operation function engine mechanics management setting
adjustments: control adjust option settings-panel variable
filter: filter bottleneck funnel
puzzle: component-part piece puzzle complexity complicated complex part segment
layers-intersect: layer overlap
stack-2: stack layered pile base foundation
cloud: cloud-store
repeat: cycle loop repeat routine circular again
refresh: update change transition shift-change transformation revolution
scissors: scissors
magnet: attraction attract
heart: heart love
heart-handshake: partnership collaboration-deal support cooperation deal-made alliance backed empathy
heartbeat: health wellbeing wellness
stethoscope: hospital doctor medical
virus: disease outbreak virus
spy: secret-agent spy secret
ghost: ghost
bug: bug flaw glitch
mood-sad: stress anxiety fear sad pain loss worry frustration misery
mood-smile: happy joy satisfaction
thumb-up: benefit approval popular good better best positive favorable
thumb-down: bad worst drawback negative adverse worse
fingerprint: identity privacy
crown: king dominance monopoly dominate flagship
diamond: value quality premium luxury valuable
dice: gamble bet chance speculative speculation volatility volatile betting luck
umbrella: cover coverage hedge hedging
ladder: career promotion
stairs: step stage phase
anchor: stability stable anchor
barrier-block: barrier block obstacle limitation restriction
traffic-cone: roadblock
wall: wall
building-community: community-center residential
building-broadcast-tower: telecom
wifi: wireless connection-wifi
router: switchgear router
clipboard-text: list checklist application review test testing record
folder: archive folder folder-of-files project
ticket: ticket voucher
gift: gift free bonus-gift
tag: price-label brand-label label
discount: discount bargain
shopping-cart: cart shopping consumer-buy purchase-order
coffee: coffee
glass-full: drink glass
sofa: couch living-room
tractor: farm agriculture
trees: forest land
fish: ocean
microphone: speech-mic interview testimony spokesperson
world: earth
atom: science physics nuclear quantum
flask: chemistry experiment lab laboratory
planet: astronomy space
swords: battle war fight competition compete conflict competitive
run: sprint hurry
walk: walk
hand-finger: click touch press-button
hand-grab: grab
friends: friend relationship
tie: suit professional corporate commercial
compass: direction guidance navigate
arrows-shuffle: mix mixed exchange trade trading swap
arrows-split: split divide branch allocation separate gap divergence
equal: equal same match identical
plus: plus addition additional extra-plus
package: bundle
flame: blaze
moon: night
car: trip
ban: ban prohibited illegal
bed: sleep
baby-carriage: baby child
calendar: january february april june july august september october november december
laptop: tech technology technological digital computation electronic electronics online desk
bank: federal civil administration commission committee council institutional
people: human personal social survivor generation talent meeting
trophy: payoff
globe: globally
arrows-split: fraction half portion mismatch disparity allocate allocated tenth
factory: steel concrete
pylon: substation transformer electrical
spy: fraud
barbell: load weight burden burdened heavyweight force effort
signal: ripple wave effect consequence cascade
clock: soon early late immediate immediately
bell: subscribe
star: feature reputation respect special specialized favorite
directions: decision decide choice choose alternative
clipboard-text: scheme proposed
heart: hope care welfare
minus: deficit shortfall
virus: pandemic
alert-triangle: friction scramble reckless
arrow-right: next straight directly ahead forward
circle-dashed: empty idle vacant missing
box: physical load-box stockpile
message-2: say said saying argue argued
brain: belief believe-in thought
swords: rivalry
report-money: money-report federal-budget
umbrella: indemnity
file-text: footnote
router: wired fiber optic
plane: drone
`;
const VERBS = `
up: increasing rising growing hike hikes exponential rise rose grow grew surge surged climb climbed jump jumped soar soared increase increased boost boosted swell swelled spike spiked skyrocket accelerate accelerated expand expanded expansion rebound recover gain upward escalate double doubled triple exceed exceeds rally rallied improve improved improvement upgrade upgraded lift lifted raise raised ramp ramped outpace balloon-up strengthen soaring climbing
down: downturn downsized shortage downhill fall fell drop dropped decline declined decrease decreased shrink shrank shrunk shrinks sink sank plunge plunged lose lost reduce reduced reduction diminish diminishing diminishes weaken weakened downward slump crash crashed dip lower lowers lowered subside dwindle tumble tumbled contract contraction slash slashed
cut: cut cuts trim trimmed trims chop eliminate eliminated remove removed cancel canceled cancelled erase
break: break broke broken collapse collapsed fail failed failure destroy destroyed crack burst fragile shatter damage damaged bankrupt default defaulted disrupt disruption
hide: hide hid conceal bury buried vanish vanished disappear obscure secretly mask
show: show shown reveal revealed expose exposed display uncover prove proof discover discovered find found appear appeared emerge emerged unveil open opened
shake: feel felt shake worry struggle struggled suffer suffered hurt threaten threatened tremble strain strained warn warned panic tighten tightened squeeze squeezed hum humming whir
spin: turn turned shift shifted rotate spin convert converted transform transformed pivot reshape reshaped switch switched reorganize move moved
hit: hit strike struck slam slammed impact impacted affect affected crush crushed collide shock land landed lands
stop: stop stopped halt halted freeze-up pause paused prevent blocked quit reject rejected refuse refused end ended ends stall stalled abandon abandoned
start: start started begin began begins launch launched trigger triggered activate spark sparked initiate introduce introduced
hold: hold held keep kept lock locked retain save saved store stored stay remain remained remains rest sit sits lie lies wait waited
ok: adopt adopted adoption approve approved confirm confirmed agree agreed accept accepted win-deal succeed achieve achieved solve solved complete completed deliver delivered commit committed settle earn earned able can-do
focus: focus focused zoom concentrate highlight highlighted emphasize target-in measure measured measuring know knew known understand understood realize consider considered remember imagine believe expect expected expects
many: billions millions thousands trillions hundreds dozens pool pooled redirect redirected multiply multiplied spread scale scaled replicate duplicate accumulate accumulated flood flooded crowd-in cluster stack-up add added adds adding
burn: burn burned burning consume consumed consuming devour swallow swallowed drain drained eat waste wasted absorb absorbed gulp
leave: leave left leaves depart quit-job walk-away escape escaped go went gone replace replaced displaced lay laid fire-off
flow: flow flows flowed pour poured funnel stream streamed pump pumped pay paid pays spend spent buy bought buys purchase purchased sell sold invest invested fund funded finance financed cost-to transfer transferred
send: send sent sends reach reached reaches deliver-to carry carried bring brought push pushed drive drove drives driven pull pulled travel traveled ship shipped return returned returns pass passed follow followed lead led leads come came comes connect-to go-to give gave gives given offer offered provide provided provides supply-to tell told tells
make: make made makes create created creates build built builds become became becomes produce produced produces cause caused mean means meant generate generated generates result-in enable enabled allow allowed let translate power powers powered powering run ran runs running need needed needs require required requires
join: connect connected connects link linked join joined joins combine combined merge merged attach shared bind tie-to depend depends relate rely partner-with pair support supported supports back-up include included includes involve use used uses using
big: big bigger biggest huge massive large larger largest enormous giant-size vast immense gigantic colossal major staggering tremendous wide deep heavy strong powerful full whole entire total
small: small smaller smallest tiny narrow thin modest slim little minor single short weak light-weight
`;
// adjectives and amounts said BEFORE the thing they describe ("lower prices", "hidden cost")
const BEFORE = `
up: higher rising more extra greater growing additional increasing soaring rapid-growth elevated
down: lower fewer less falling declining shrinking cheaper reduced reducing slower diminishing
hide: hidden silent invisible quiet
shake: tighter unstable shaky
big: big bigger biggest huge massive large larger largest enormous vast immense major total whole entire full deep heavy strong
small: small smaller tiny narrow modest single short thin
`;
const SMALL = `the a an and or but of to in on at for with by from as is are was were be been being it its this that these those there here their they them he she his her him i me my we us our you your yours so if then than when while who whom whose which what how why where will would shall should can could may might must do does did done has have had having not no nor never into onto upon about over under out off up down through across between among against toward towards within during before after since until till because although though whether either neither both each every any some such also too very just only even still yet already almost quite rather really actually simply indeed however instead therefore thus hence once now always often sometimes usually again more most much many few own same other another others else per via one ones thing things way ways lot lots kind like it's that's there's they're we're you're you'll we'll they'll he's she's what's let's i'm you've we've they've get gets got getting going goes itself themselves yourself himself herself anything something nothing everything`;
export const NEGATIVES = new Set(["not", "never", "without", "isn't", "aren't", "wasn't", "weren't", "don't", "doesn't", "didn't", "can't", "cannot", "couldn't", "won't", "wouldn't", "shouldn't", "hasn't", "haven't", "no"]);
export const SMALL_WORDS = new Set(SMALL.split(' '));

function table(src) {
  const m = new Map();
  for (const row of src.trim().split('\n')) {
    const at = row.indexOf(':');
    for (const w of row.slice(at + 1).trim().split(/\s+/)) if (!m.has(w)) m.set(w, row.slice(0, at));
  }
  return m;
}
const NOUN = table(NOUNS);
const VERB = table(VERBS);
const PRE = table(BEFORE);

/** A spoken word without its punctuation, lower case, straight apostrophes. */
export const plain = (w) => String(w || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[‐‑–—]/g, '-').replace(/^[^\p{L}\p{N}$&]+|[^\p{L}\p{N}%&]+$/gu, '');

function forms(w) {
  const out = [w];
  const b = w.replace(/'s$|s'$/, '');
  out.push(b);
  if (/ies$/.test(b)) out.push(`${b.slice(0, -3)}y`);
  if (/es$/.test(b)) out.push(b.slice(0, -2), b.slice(0, -1));
  else if (/s$/.test(b) && !/ss$/.test(b)) out.push(b.slice(0, -1));
  if (/ied$/.test(b)) out.push(`${b.slice(0, -3)}y`);
  if (/ed$/.test(b)) out.push(b.slice(0, -2), b.slice(0, -1), b.slice(0, -3));
  if (/ing$/.test(b) && b.length > 5) out.push(b.slice(0, -3), `${b.slice(0, -3)}e`, b.slice(0, -4));
  return out;
}

/**
 * What the dictionary knows about a word: { pre } (said before its thing), { act }, { link }, { pic } or null.
 * A word can be a thing and an action ("cut", "fund", "return"): the caller may ask for the thing first.
 */
export function lookUp(word, { thing = false } = {}) {
  const fs_ = forms(plain(word));
  const first = (m) => { for (const f of fs_) if (m.has(f)) return m.get(f); return null; };
  const p = first(new Map([...PRE].filter(([k]) => fs_[0] === k)));
  if (p) return { pre: p };
  const n = first(NOUN);
  const v = first(VERB);
  if (n && (thing || !v)) return { pic: n };
  if (v) return LINKS.includes(v) ? { link: v } : { act: v };
  // a long word made of known parts: "hyper-scale", "AI-ready", "high-density"
  const part = plain(word).split('-').filter((x) => x.length > 1);
  if (part.length > 1) for (const x of part.reverse()) { const g = lookUp(x, { thing: true }); if (g) return g.pre ? { act: g.pre } : g; }
  return null;
}
