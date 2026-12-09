// Pictures and clips for the mixed documentary (issue #128, 2026-12-05): the free
// picture library (old art first, bad pictures blocked), AI drawings in three
// styles, stock clips, and fallbacks so that no beat is ever left blank.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  pictureAllowed, scorePicture, pickPicture, queryTerms, relevance, agnesPrompt, agnesImage, makeDrawing, pngSize, rowsFromImageInfo, resolveSceneMedia, shrinkClip, WIKI_UA,
  greenShare, isGreenScreen, findStockClip,
} from '../lib/scene-media.mjs';

const PIC = (title, extra = {}) => ({ title, description: '', licence: 'Public domain', width: 2000, height: 1200, url: 'https://upload.wikimedia.org/x.jpg', ...extra });

test('relevance: a picture must be about the search words — a Han-dynasty horse is no picture of "Byzantine silk"', () => {
  const terms = queryTerms('The Great Silk Road caravans');
  assert.deepEqual(terms, ['silk', 'road', 'caravan'], 'empty words like "the" and "great" are dropped, plurals folded');
  assert.deepEqual(queryTerms(''), []);
  assert.deepEqual(queryTerms('the old art of'), []);
  assert.equal(relevance({ title: 'Anything.jpg' }, []).ok, true, 'no search words = nothing to check');
  assert.equal(relevance({ title: 'A caravan on the Silk Road.jpg' }, terms).ok, true, 'a title that names every word');
  // three words: all three, or it is another thing (6 Dec 2026 — the portrait of a LATER Han emperor was once shown for Emperor Wu)
  assert.deepEqual(queryTerms('Emperor Wu of Han'), ['emperor', 'wu', 'han'], 'two-letter words are names and stay');
  assert.equal(relevance({ title: 'Han Guangwu Di.jpg' }, queryTerms('Emperor Wu of Han')).ok, false, '"Guangwu" is not "Wu": not any Han emperor is Emperor Wu');
  assert.equal(relevance({ title: '漢武帝.jpg', description: 'Emperor Wu of Han' }, queryTerms('Emperor Wu of Han')).ok, true);
  assert.equal(relevance({ title: 'Caves near Dunhuang.jpg' }, ['mogao', 'cave', 'dunhuang']).ok, false, 'two of three words: caves near Dunhuang are not the Mogao Caves');
  assert.equal(relevance({ title: 'Caves in France.jpg' }, ['mogao', 'cave', 'dunhuang']).ok, false, 'one of three is not');
  assert.equal(relevance({ title: 'Mogao Caves at Dunhuang.jpg' }, ['mogao', 'cave', 'dunhuang']).ok, true);
  assert.equal(relevance({ title: 'Mogao Caves Dunhuang Grottoes.jpg' }, ['mogao', 'caves', 'dunhuang', 'grottoes']).ok, true);
  assert.equal(relevance({ title: 'Mogao Caves Grottoes.jpg' }, ['mogao', 'caves', 'dunhuang', 'grottoes']).ok, true, 'four words: one may be missing');
  assert.equal(relevance({ title: 'Caves near Dunhuang.jpg' }, ['mogao', 'caves', 'dunhuang', 'grottoes']).ok, false, 'but never the last one');
  assert.equal(relevance({ title: 'Siege of an enemy town.jpg' }, queryTerms('Siege of Caffa')).ok, false, 'one of two named things is a different thing');
  assert.equal(relevance({ title: 'Siege of Caffa.jpg' }, queryTerms('Siege of Caffa')).ok, true);
  const city = queryTerms('Han cities');
  assert.equal(relevance({ title: 'The cities of the Han.jpg' }, city).hit, 2, '"city" finds "cities"');
  assert.equal(relevance({ title: 'City walls.jpg' }, city).ok, false);
  assert.equal(relevance({ title: 'Doutielt1.jpg', tags: 'Black Death' }, queryTerms('Black Death')).ok, true, 'a category may carry the words a bare file name lacks');
  assert.equal(relevance({ title: 'Siege of an enemy town.jpg', tags: 'Sieges of Assyria' }, queryTerms('Siege of Caffa')).ok, false, 'but it cannot make up a missing word');
  assert.equal(relevance({ title: 'Doutielt1.jpg', description: 'Citizens of Tournai bury the dead during the Black Death' }, queryTerms('Black Death burial')).ok, true, 'the description may carry the words ("bury" is the "burial" asked for)');
  // the last word is the thing itself: a photo of silk is no "Silk Road map", a plague doctor no burial
  const map = queryTerms('Silk Road Map');
  assert.deepEqual(map, ['silk', 'road', 'map']);
  assert.equal(relevance({ title: 'Silk from Mawangdui.jpg', tags: 'Silk Road' }, map).ok, false, 'two words of three — but no map');
  assert.equal(relevance({ title: 'A 19th century map of the Silk Road.jpg' }, map).ok, true);
  assert.equal(relevance({ title: 'Plague doctor.jpg', tags: 'Black Death' }, queryTerms('Black Death burial')).ok, false);
  assert.equal(relevance({ title: 'Triumph of Death Brueghel.jpg' }, queryTerms('Triumph of Death Bruegel')).ok, true, 'a long word may end differently than the planner wrote it');
  // a picture that names none of the words itself — only its categories do — is not about them
  const portrait = { title: '武官肖像.jpg', description: '明代寫實容像', tags: 'Clothing of China | Portrait paintings of the Ming Dynasty | Hanfu in art' };
  assert.equal(relevance(portrait, queryTerms('Great Wall of China Han')).ok, false, 'a Ming portrait from the "Han Chinese" article is no picture of the Han wall');
  assert.equal(relevance({ title: 'Doutielt1.jpg', description: 'Citizens of Tournai bury the dead during the Black Death' }, queryTerms('Black Death')).ok, true, 'its own description names the words');
  const hanHorse = PIC('CMOC Treasures of Ancient China exhibit - painted figure of a cavalryman, horse detail.jpg', { description: 'painted figure, Han dynasty', licence: 'CC BY-SA 2.5' });
  assert.equal(pickPicture([hanHorse], 'art', queryTerms('Byzantine silk')), null, 'a picture that is not about the search never wins');
  const silk = PIC('Byzantine silk textile with elephants.jpg', { description: 'fragment of a woven silk, 8th century' });
  assert.equal(pickPicture([hanHorse, silk], 'art', queryTerms('Byzantine silk')).title, silk.title);
  // the picture named after all the words beats a prettier one named after half of them
  const chinese = PIC('Court ladies pounding silk, a painting.jpg', { lead: true });
  assert.equal(pickPicture([chinese, silk], 'art', queryTerms('Byzantine silk')).title, silk.title);
  assert.equal(pickPicture([hanHorse], 'art'), hanHorse, 'without search words the old rule stands');
  assert.equal(pickPicture([silk, hanHorse], 'art', queryTerms('Byzantine silk'), new Set([silk.title])), null, 'a picture that is already in the video is passed over — and one that is not about the search does not take its place');
  assert.equal(pickPicture([silk, chinese], 'art', [], new Set([silk.title])), chinese, 'without search words the next best picture takes its place');
  // the main picture of the article on the subject beats a photo whose file name says more of the words
  const wu = queryTerms('Emperor Wu of Han');
  const wuPortrait = PIC('漢武帝.jpg', { description: 'Traditional portrait of Emperor Wu of Han from an ancient Chinese book', width: 450, height: 613, lead: true });
  const tomb = PIC('Han Wudi Tomb.jpg', { description: 'Maoling: Tomb of Emperor Han Wudi, 141-87 BC, Shaanxi Province, a print of the site', licence: 'CC0', width: 5184, height: 3456 });
  assert.equal(pickPicture([tomb, wuPortrait], 'art', wu).title, wuPortrait.title, 'the portrait of Emperor Wu, not a photo of his tomb');
  assert.equal(pickPicture([tomb], 'art', wu).title, tomb.title, 'once the portrait is in the video, the tomb picture may follow');
  // a museum's study of a pedestal is the last choice, even when its file name says all the words and it is free
  const pedestal = PIC('Marcus Aurelius Statue, pedestal, elevation (recto).jpg', { description: 'Drawing; Drawings Marcus Aurelius Statue, pedestal', licence: 'CC0', width: 3579, height: 2488 });
  const bust = PIC('MSR-ra-61-b-1-DM.jpg', { description: 'Marble bust of Roman Emperor Marcus Aurelius', licence: 'CC BY-SA 4.0', width: 3000, height: 4000, lead: true });
  assert.equal(pickPicture([pedestal, bust], 'place', queryTerms('Marcus Aurelius')).title, bust.title, 'the bust of the emperor, not the plan of a pedestal');
  assert.equal(pickPicture([pedestal], 'place', queryTerms('Marcus Aurelius')).title, pedestal.title, 'with nothing else, the study is still a picture of the subject');
});

test('pickPicture: an old painting wins over a modern photo; bad, non-free and non-picture files never show', () => {
  const rows = [
    PIC('Acral gangrene due to plague.jpg'),
    PIC('Salt transport by a camel train.jpg', { licence: 'CC BY-SA 4.0', description: 'photograph of camels in Ethiopia' }),
    PIC('Trionfo della morte, già a palazzo sclafani.jpg', { description: 'fresco, 15th century' }),
    PIC('Some modern view.jpg', { licence: 'CC BY-NC 2.0' }),
    PIC('Flag of Genoa.svg'),
    PIC('Small.jpg', { width: 600 }),
    PIC('London locator map.png'),
  ];
  assert.equal(pickPicture(rows, 'art').title, 'Trionfo della morte, già a palazzo sclafani.jpg');
  assert.equal(pickPicture(rows.filter((r) => !/Trionfo/.test(r.title)), 'art'), null, 'no old artwork = nothing (the beat falls back to a drawing)');
  assert.equal(pickPicture(rows, 'place').title, 'Trionfo della morte, già a palazzo sclafani.jpg', 'for a place the best picture wins, art included');
  assert.equal(pickPicture(rows.filter((r) => !/Trionfo/.test(r.title)), 'place').title, 'Salt transport by a camel train.jpg');
  assert.equal(pictureAllowed(rows[0]).ok, false);
  assert.match(pictureAllowed(rows[0]).why, /medical|gross/);
  assert.equal(pictureAllowed(rows[3]).why, 'licence');
  assert.equal(pictureAllowed(rows[4]).why, 'not a picture');
  assert.equal(pictureAllowed(rows[5]).why, 'too small');
  assert.equal(pictureAllowed(PIC('漢武帝.jpg', { width: 450, height: 613 })).ok, true, 'a tall page (the portrait of Emperor Wu of Han) lies whole on its print: its height is what counts');
  assert.equal(pictureAllowed(PIC('A very thin strip.jpg', { width: 300, height: 900 })).why, 'too small', 'but not a strip that is more than about five times taller than wide');
  assert.equal(pictureAllowed(PIC('A small page.jpg', { width: 400, height: 500 })).why, 'too small', 'nor a small page');
  assert.equal(pictureAllowed(PIC('Antique map of Europe 1700.jpg')).why, 'not a picture', 'no map from the library: the video draws its own maps');
  assert.equal(pictureAllowed(PIC('Han Expansion.png')).why, 'not a picture', 'a Wikipedia map with its legend was once shown as a "historic portrait"');
  assert.equal(pictureAllowed(PIC('Xinhai china.jpg', { tags: 'Old maps of China | 1912' })).why, 'not a picture', 'nor a file that sits in "Maps of …"');
  assert.equal(pictureAllowed(PIC('Tabula Peutingeriana.jpg', { description: 'a parchment road itinerary, 13th-century copy' })).ok, true, 'an old parchment artwork is a picture even though it shows roads');
  assert.equal(pictureAllowed(PIC('Digitisation of a Dunhuang manuscript.jpg')).why, 'not a picture', 'a photo of a person at work is no scene');
  assert.equal(pictureAllowed(PIC('Mogao Caves visitors 2019.jpg')).why, 'not a picture');
});

test('scorePicture: the title counts more than the description, a modern photo loses points', () => {
  assert.ok(scorePicture(PIC('The Triumph of Death painting.jpg')) > scorePicture(PIC('Triumph of Death.jpg', { description: 'a painting' })));
  assert.ok(scorePicture(PIC('Caffa.jpg', { description: 'view of the town' })) > scorePicture(PIC('Caffa photograph 2019.jpg')));
  assert.ok(scorePicture(PIC('Tall view of a wall.jpg', { height: 3000 })) < scorePicture(PIC('Caffa.jpg'))); // a tall picture fills the screen badly
  assert.ok(scorePicture(PIC('Portrait of a merchant.jpg')) > scorePicture(PIC('Caffa.jpg')), 'a portrait counts as old artwork');
  assert.ok(scorePicture(PIC('Marcus Aurelius Statue, pedestal, elevation.jpg')) < scorePicture(PIC('Portrait of Marcus Aurelius.jpg')), 'the person beats a plan of the pedestal');
  assert.match(WIKI_UA, /github\.com\/muzzamilhassan\/automation/); // the library wants a contact in the User-Agent
});

test('agnesPrompt: the three drawing styles and the photo style, each with the subject and no text in the picture', () => {
  for (const s of ['engraving', 'flat', 'paper', 'photo']) {
    const p = agnesPrompt('a camel caravan crossing dunes', s);
    assert.match(p, /a camel caravan crossing dunes/);
    assert.match(p, /no text, no letters, no words/);
  }
  assert.match(agnesPrompt('x', 'flat'), /navy, cream and warm gold/);
  assert.match(agnesPrompt('x', 'engraving'), /engraving/);
  assert.match(agnesPrompt('x', 'paper'), /torn paper/);
  assert.match(agnesPrompt('x', 'photo'), /photograph/);
  assert.equal(agnesPrompt('x', 'engraving'), agnesPrompt('x', 'unknown'), 'an unknown style falls back to the engraving');
});

test('rowsFromImageInfo: library answers become clean rows (no html, no tracking tail, no "File:")', () => {
  const api = { query: { pages: {
    a: { title: 'File:Brueghel.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/1/1/Brueghel.jpg?utm_source=x', thumburl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1/Brueghel.jpg/1920px-Brueghel.jpg?utm_source=y', width: 2362, height: 1683, extmetadata: { LicenseShortName: { value: 'Public domain' }, ImageDescription: { value: 'A <a href="#">painting</a> by Jan&nbsp;Brueghel' }, Artist: { value: 'Jan <b>Brueghel</b>' }, Categories: { value: '<a href="#">Dance of Death</a>; <a href="#">Paintings by Jan Brueghel</a>' } } }] },
    b: { title: 'File:Missing.jpg', missing: '' },
  } } };
  const rows = rowsFromImageInfo(api, { lead: ['File:Brueghel.jpg'], of: { 'File:Brueghel.jpg': 'Dance of Death' } });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Brueghel.jpg');
  assert.equal(rows[0].article, 'Dance of Death');
  assert.equal(rows[0].url, 'https://upload.wikimedia.org/wikipedia/commons/1/1/Brueghel.jpg');
  assert.equal(rows[0].thumb, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1/Brueghel.jpg/1920px-Brueghel.jpg');
  assert.equal(rows[0].description, 'A painting by Jan Brueghel');
  assert.equal(rows[0].artist, 'Jan Brueghel');
  assert.equal(rows[0].tags, 'Dance of Death ; Paintings by Jan Brueghel');
  assert.equal(rows[0].lead, true);
  // the main picture is listed with underscores and the file itself with spaces: still the same picture
  const main = { query: { pages: { x: { title: 'File:Paul Fürst, Doctor Schnabel.png', imageinfo: [{ url: 'https://upload.wikimedia.org/p.png', width: 1600, height: 2200 }] } } } };
  assert.equal(rowsFromImageInfo(main, { lead: ['File:Paul_Fürst,_Doctor_Schnabel.png'], of: { 'File:Paul_Fürst,_Doctor_Schnabel.png': 'Plague doctor' } })[0].lead, true);
  assert.equal(rowsFromImageInfo(main, { of: { 'File:Paul_Fürst,_Doctor_Schnabel.png': 'Plague doctor' } })[0].article, 'Plague doctor');
  assert.deepEqual(rowsFromImageInfo({}), []);
});

test('agnesImage: waits after a rate limit, sends the key only in the header, never prints it', async () => {
  const calls = [];
  const fake = async (url, init) => {
    calls.push({ url, init });
    if (calls.length === 1) return { ok: false, status: 429 };
    return { ok: true, status: 200, json: async () => ({ data: [{ b64_json: Buffer.from('JPEGDATA').toString('base64') }] }) };
  };
  const key = 'secret-key-123';
  const logs = [];
  const waits = [];
  const out = await agnesImage({ key, prompt: 'a ship', fetchImpl: fake, sleep: async (ms) => { waits.push(ms); }, log: (m) => logs.push(m) });
  assert.equal(out.buf.toString(), 'JPEGDATA');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${key}`);
  assert.equal(JSON.parse(calls[0].init.body).model, 'agnes-image-2.5-flash');
  assert.ok(waits[0] >= 5000, 'a rate limit is answered with a real pause');
  assert.ok(logs.every((l) => !l.includes(key)), 'the key never appears in a log line');
  // an image address in the answer is downloaded
  let got = 0;
  const byUrl = async (url) => { got++; return url.endsWith('/generations') ? { ok: true, status: 200, json: async () => ({ data: [{ url: 'https://cdn.example/x.png' }] }) } : { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('PNGDATA').buffer }; };
  const o2 = await agnesImage({ key, prompt: 'a ship', fetchImpl: byUrl, sleep: async () => {}, log: () => {} });
  assert.equal(o2.buf.toString(), 'PNGDATA');
  assert.equal(got, 2);
});

test('makeDrawing: a drawing comes back with its real size and its maker is named on screen', async () => {
  const png = Buffer.alloc(6000); // a PNG header says its size in bytes 16-23
  png[0] = 0x89; png[1] = 0x50; png.writeUInt32BE(1312, 16); png.writeUInt32BE(736, 20);
  assert.deepEqual(pngSize(png), { w: 1312, h: 736 });
  assert.deepEqual(pngSize(Buffer.from('not a png')), {});
  const asked = [];
  const fake = async (url, init) => { asked.push(JSON.parse(init.body).prompt); return { ok: true, status: 200, json: async () => ({ data: [{ b64_json: png.toString('base64') }] }) }; };
  const out = await makeDrawing({ key: 'k', subject: 'a camel caravan', style: 'flat', fetchImpl: fake, sleep: async () => {}, now: () => 1000 });
  assert.deepEqual([out.w, out.h, out.ext], [1312, 736, 'png']);
  assert.match(asked[0], /Flat vector editorial illustration/);
});

test('shrinkClip: a 4K stock clip becomes a 720p copy for the render; a failed copy keeps the original', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shrink-'));
  const big = path.join(dir, 's04-clip.mp4');
  fs.writeFileSync(big, Buffer.alloc(20000, 1));
  const calls = [];
  const make = (args) => { calls.push(args); fs.writeFileSync(args[args.length - 1], Buffer.alloc(30000, 2)); return { status: 0 }; };
  const small = shrinkClip(big, { run: make });
  assert.equal(small, path.join(dir, 's04-clip.web.mp4'));
  assert.ok(calls[0].includes("scale='min(1280,iw)':-2"), 'never bigger than 1280 wide, the shape kept');
  assert.ok(calls[0].includes('-an'), 'sound is dropped: the narration speaks over it');
  assert.equal(shrinkClip(big, { run: () => ({ status: 1 }) }), big, 'a failed copy keeps the original');
  assert.equal(shrinkClip(big, { run: () => { throw new Error('no ffmpeg'); } }), big);
  fs.rmSync(small);
  assert.equal(shrinkClip(big, { run: () => ({ status: 0 }) }), big, 'a copy that was not really written is not used');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('greenShare + isGreenScreen: a clip filmed on a green screen is refused — grass and leaves are not chroma green', async () => {
  const px = (r, g, b) => [r, g, b];
  const frame = (fill, share, w = 64, h = 36) => {
    const out = [];
    for (let i = 0; i < w * h; i++) out.push(...(i < w * h * share ? fill : px(120, 110, 100)));
    return Buffer.from(out);
  };
  assert.ok(greenShare(frame(px(77, 255, 36), 0.6)) > 0.5, 'the chroma green of a real stock clip (measured in run 47988886511)');
  assert.ok(greenShare(frame(px(77, 255, 36), 0.6)) < 0.65, 'only the green pixels count');
  assert.equal(greenShare(frame(px(0, 177, 64), 1)), 1, 'the textbook chroma green too');
  assert.equal(greenShare(frame(px(60, 140, 50), 1)), 0, 'a meadow keeps about half as much red as green');
  assert.equal(greenShare(frame(px(110, 210, 70), 1)), 0, 'sunlit grass too');
  assert.equal(greenShare(frame(px(230, 120, 40), 1)), 0, 'a sunset');
  assert.equal(greenShare(Buffer.alloc(0)), 0);
  // one small frame one second in decides; a clip that cannot be read is not refused
  const calls = [];
  const green = isGreenScreen('a.mp4', { run: (args) => { calls.push(args); return { status: 0, stdout: frame(px(77, 255, 36), 0.7) }; } });
  assert.equal(green, true);
  assert.ok(calls[0].includes('-ss') && calls[0].includes('1') && calls[0].includes('rgb24'), 'the frame is taken one second in as raw rgb');
  assert.equal(isGreenScreen('b.mp4', { run: () => ({ status: 0, stdout: frame(px(60, 140, 50), 1) }) }), false);
  assert.equal(isGreenScreen('c.mp4', { run: () => ({ status: 1 }) }), false, 'ffmpeg failed: not refused on a guess');
  assert.equal(isGreenScreen('d.mp4', { run: () => { throw new Error('no ffmpeg'); } }), false);
  // the finder deletes such a clip and reports nothing — the beat goes on to a still
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'green-clip-'));
  const big = path.join(dir, 's23-clip.mp4');
  fs.writeFileSync(big, Buffer.alloc(20000, 1));
  const logs = [];
  const none = await findStockClip({ key: 'k', query: 'horse galloping', outPath: big, shrink: (f) => f, log: (m) => logs.push(m), green: () => true,
    fetchClip: async () => ({ file: big, duration: 9, width: 1920, height: 1080 }) });
  assert.equal(none, null);
  assert.equal(fs.existsSync(big), false, 'the green-screen file is not left behind');
  assert.match(logs.join(' | '), /green screen/);
  const okFile = path.join(dir, 's13-clip.mp4');
  fs.writeFileSync(okFile, Buffer.alloc(20000, 1));
  const good = await findStockClip({ key: 'k', query: 'camel caravan desert', outPath: okFile, shrink: (f) => f, log: () => {}, green: () => false,
    fetchClip: async () => ({ file: okFile, duration: 9, width: 3840, height: 2160 }) });
  assert.deepEqual([good.duration, good.w, good.h], [9, 3840, 2160]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('resolveSceneMedia: every beat ends with a real picture or clip, or falls back to a paper card — never a blank', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-media-'));
  const scenes = [
    { show: { kind: 'archive', find: 'Triumph of Death', caption: 'Death won' } },     // the library has the painting
    { show: { kind: 'archive', find: 'Caffa siege painting', caption: 'The siege' } }, // no art, no photo -> a drawing is made
    { show: { kind: 'draw', draw: 'a rat on a ship', style: 'paper' } },               // nothing works -> paper card
    { show: { kind: 'clip', find: 'ocean storm' } },                                   // no stock clip -> a still of the sea
    { show: { kind: 'paper', title: 'The toll' } },
    {},
  ];
  const calls = [];
  const res = await resolveSceneMedia(scenes, {
    outDir: dir, relDir: 'scene-media/x', log: () => {},
    library: async (q, want) => { calls.push(`library:${want}:${q}`); return /Triumph/.test(q) || /ocean storm/.test(q) ? { buf: Buffer.from('IMG'), ext: 'jpg', credit: 'Pieter Bruegel · Wikimedia Commons', licence: 'CC BY-SA 4.0', w: 1920, h: 1473 } : null; },
    drawing: async (subject, style) => { calls.push(`drawing:${style}:${subject}`); return /Caffa/.test(subject) ? { buf: Buffer.from('AI'), ext: 'png' } : null; },
    video: async (q) => { calls.push(`video:${q}`); return null; },
  });
  assert.deepEqual(scenes.map((s) => (s.show && s.show.ready ? s.show.ready.source : undefined)), ['library', 'ai', 'none', 'library', undefined, undefined]);
  assert.deepEqual(calls, ['library:art:Triumph of Death', 'library:art:Caffa siege painting', 'library:place:Caffa siege painting', 'drawing:engraving:Caffa siege painting', 'drawing:paper:a rat on a ship', 'video:ocean storm', 'library:place:ocean storm']);
  assert.equal(scenes[3].show.ready.as, 'still', 'a still stands in for a missing clip');
  assert.equal(fs.readFileSync(path.join(dir, 's01-archive.jpg'), 'utf8'), 'IMG');
  assert.equal(fs.readFileSync(path.join(dir, 's02-archive.png'), 'utf8'), 'AI');
  assert.equal(scenes[1].show.ready.file, 'scene-media/x/s02-archive.png');
  assert.deepEqual([scenes[0].show.ready.licence, scenes[0].show.ready.w, scenes[0].show.ready.h], ['CC BY-SA 4.0', 1920, 1473], 'the renderer learns the licence (it is shown) and the shape (it lays the picture out)');
  assert.deepEqual(res.tally, { library: 2, ai: 1, stock: 0, none: 1 });
  assert.deepEqual(res.credits, ['scene 1: Pieter Bruegel · Wikimedia Commons (CC BY-SA 4.0) — "Triumph of Death"', 'scene 2: AI illustration (Agnes) — "Caffa siege painting"', 'scene 4: Pieter Bruegel · Wikimedia Commons (CC BY-SA 4.0) — "ocean storm"']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('resolveSceneMedia: one library picture is never shown twice in one video — the next beat goes on to another source', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-media-twice-'));
  const scenes = [
    { show: { kind: 'archive', find: 'Byzantine silk', caption: 'Silk' } },
    { show: { kind: 'archive', find: 'Silk Road map', caption: 'The road' } },
    { show: { kind: 'clip', find: 'silk road' } },
  ];
  const logs = [];
  // the library answers every search with the same picture
  const same = { buf: Buffer.from('IMG'), ext: 'jpg', of: 'Silk from Mawangdui.jpg', credit: 'Wikimedia Commons', licence: 'Public domain', w: 2000, h: 1200 };
  const res = await resolveSceneMedia(scenes, {
    outDir: dir, relDir: 'scene-media/x', log: (m) => logs.push(m),
    library: async () => same,
    drawing: async () => ({ buf: Buffer.from('AI'), ext: 'png' }),
    video: async () => null,
  });
  assert.deepEqual(scenes.map((s) => s.show.ready.source), ['library', 'ai', 'ai']);
  assert.match(logs.join('\n'), /"Silk from Mawangdui\.jpg" is already in this video — looking for something else/);
  assert.deepEqual(res.tally, { library: 1, ai: 2, stock: 0, none: 0 });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('resolveSceneMedia: the drawings of one video never use the same style twice in a row — all three styles appear', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-media-styles-'));
  const scenes = [
    { show: { kind: 'archive', find: 'The fall of a town', caption: 'A drawing' } }, // nothing found -> a drawing stands in
    { show: { kind: 'archive', find: 'The escape', caption: 'A drawing' } },        // nothing found -> a drawing stands in
    { show: { kind: 'draw', draw: 'a camel caravan', style: 'paper' } },            // the planner repeats the last style
    { show: { kind: 'draw', draw: 'a ship in a storm', style: 'flat' } },
    { show: { kind: 'clip', find: 'ocean storm' } },                                 // no clip, no still -> a photo-style drawing (not one of the three)
    { show: { kind: 'archive', find: 'A wall', caption: 'A drawing' } },
  ];
  const styles = [];
  await resolveSceneMedia(scenes, {
    outDir: dir, relDir: 'scene-media/x', log: () => {},
    library: async () => null,
    drawing: async (subject, style) => { styles.push(style); return { buf: Buffer.from('AI'), ext: 'png' }; },
    video: async () => null,
  });
  assert.deepEqual(styles, ['engraving', 'flat', 'paper', 'flat', 'photo', 'engraving']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('resolveSceneMedia: a beat whose shot list asks for more pictures gets them — the next library picture, else a drawing of the same subject seen nearer or wider', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-media-shots-'));
  const scenes = [
    { show: { kind: 'archive', find: 'Triumph of Death', caption: 'Death won', shots: [{ at: 0, pic: 0, punch: 0 }, { at: 2000, pic: 0, punch: 1 }, { at: 4000, pic: 1, punch: 0 }, { at: 6000, pic: 1, punch: 1 }, { at: 8000, pic: 2, punch: 0 }] } },
    { show: { kind: 'draw', draw: 'a camel caravan crossing dunes', style: 'flat', shots: [{ at: 0, pic: 0, punch: 0 }, { at: 2000, pic: 0, punch: 1 }, { at: 4000, pic: 1, punch: 0 }] } },
  ];
  const pics = [
    { buf: Buffer.from('ONE'), ext: 'jpg', of: 'Triumph of Death Brueghel.jpg', credit: 'Pieter Bruegel · Wikimedia Commons', licence: 'Public domain', w: 1920, h: 1473 },
    { buf: Buffer.from('TWO'), ext: 'jpg', of: 'The Triumph of Death Lazzaro.jpg', credit: 'Wikimedia Commons', licence: 'Public domain', w: 1200, h: 900 },
  ];
  const asks = [];
  const res = await resolveSceneMedia(scenes, {
    outDir: dir, relDir: 'scene-media/x', log: () => {},
    // the library knows two paintings of the subject and never gives one that is already in the video
    library: async (q, want, skip) => { asks.push(`${want}:${q}:${[...skip].join('+') || '-'}`); return pics.find((p) => !skip.has(p.of)) || null; },
    drawing: async (subject, style) => { asks.push(`drawing:${style}:${subject}`); return { buf: Buffer.from(`AI:${subject}`), ext: 'png' }; },
    video: async () => null,
  });
  assert.deepEqual(scenes[0].show.next.map((n) => n.source), ['library', 'ai'], 'two paintings, then a drawing stands in for the third picture');
  assert.deepEqual([scenes[0].show.ready.file, ...scenes[0].show.next.map((n) => n.file)], ['scene-media/x/s01-archive.jpg', 'scene-media/x/s01-archive-2.jpg', 'scene-media/x/s01-archive-3.png']);
  assert.equal(fs.readFileSync(path.join(dir, 's01-archive-2.jpg'), 'utf8'), 'TWO');
  assert.equal(fs.readFileSync(path.join(dir, 's01-archive-3.png'), 'utf8'), 'AI:Triumph of Death');
  assert.deepEqual(scenes[1].show.next.map((n) => n.file), ['scene-media/x/s02-draw-2.png']);
  assert.equal(fs.readFileSync(path.join(dir, 's02-draw-2.png'), 'utf8'), 'AI:a close view of a camel caravan crossing dunes', 'the second drawing of a beat looks at the same subject nearer');
  assert.deepEqual(asks.slice(0, 3), ['art:Triumph of Death:-', 'art:Triumph of Death:Triumph of Death Brueghel.jpg', 'art:Triumph of Death:Triumph of Death Brueghel.jpg+The Triumph of Death Lazzaro.jpg'], 'every search passes over what the video already shows');
  assert.deepEqual(res.tally, { library: 2, ai: 3, stock: 0, none: 0 });
  assert.equal(res.credits.length, 5, 'every picture is named for the video description');
  assert.deepEqual(asks.filter((a) => a.startsWith('drawing:')).map((a) => a.split(':').slice(0, 2).join(':')).slice(1), ['drawing:flat', 'drawing:flat'], 'the drawings of one beat keep one style (the same subject nearer is the same family)');
  fs.rmSync(dir, { recursive: true, force: true });
});
