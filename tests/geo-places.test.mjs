// Living Map place lookup (issue #128): lib/geo-places.mjs is the ONLY source
// of coordinates for the map — the planner may use ids it finds here, nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findPlaces, placeById, countryName, placeLine } from '../lib/geo-places.mjs';

const ids = (s) => findPlaces(s).map((c) => c.id);

test('the place list is well-formed: unique ids, coordinates in range, a known kind', () => {
  const data = JSON.parse(fs.readFileSync(new URL('../lib/geo-places.json', import.meta.url), 'utf8'));
  assert.ok(data.places.length > 5000, `only ${data.places.length} places`);
  const seen = new Set();
  const kinds = new Set(['city', 'country', 'region', 'sea']);
  for (const p of data.places) {
    assert.ok(p.id && !seen.has(p.id), `duplicate or missing id: ${p.id}`); seen.add(p.id);
    assert.ok(p.name, `${p.id}: no name`);
    assert.ok(Number.isFinite(p.lat) && Math.abs(p.lat) <= 90, `${p.id}: lat ${p.lat}`);
    assert.ok(Number.isFinite(p.lon) && Math.abs(p.lon) <= 180, `${p.id}: lon ${p.lon}`);
    assert.ok(kinds.has(p.kind), `${p.id}: kind ${p.kind}`);
    if (p.kind === 'country') assert.match(String(p.n3), /^\d{3}$/, `${p.id}: a country needs its map-shape id`);
  }
});

test('placeById / countryName / placeLine', () => {
  const caffa = placeById('caffa');
  assert.equal(caffa.name, 'Caffa');
  assert.equal(caffa.cc, 'UA');
  assert.equal(caffa.kind, 'city');
  assert.equal(placeById('atlantis'), null);
  assert.equal(placeById(null), null);
  assert.equal(countryName('UA'), 'Ukraine');
  assert.equal(countryName('XX'), null);
  assert.equal(placeLine(caffa), 'caffa — Caffa (Ukraine) [city]');
});

test('whole words only; a lowercase word is never a place', () => {
  assert.deepEqual(ids('China makes silk.'), ['cn']);
  assert.deepEqual(ids('they split the money in china.'), []);
  assert.deepEqual(ids('He was a roman citizen.'), []);
});

test('a name that is also a common word needs a capital letter, even at a sentence start', () => {
  assert.deepEqual(ids('nice weather in split'), []);
  assert.deepEqual(ids('Nice weather today.'), []);
  assert.deepEqual(ids('Reading is a town in England.'), ['gb']); // "Reading" alone stays a word
  assert.deepEqual(ids('He lived in Mobile, Alabama.'), ['mobile']); // written as a name mid-sentence
});

test('a longer name wins over a word inside it; the bare id goes to the old-world town', () => {
  const found = findPlaces('The city of New York is big. York is old.');
  assert.deepEqual(found.map((c) => c.id), ['new-york', 'york', 'york-us']);
  assert.equal(found[0].surface, 'New');
  assert.equal(placeById('york').cc, 'GB');
  assert.equal(placeById('york-us').cc, 'US');
});

test('old names, apostrophes and Saint/St spellings', () => {
  assert.deepEqual(ids("Silk from Chang'an reached Rome."), ['chang-an', 'rome']);
  assert.deepEqual(ids("Xi'an is an ancient capital."), ['xi-an']);
  assert.deepEqual(ids('Constantinople was the largest city in Europe.'), ['constantinople', 'europe']);
  const spb = findPlaces('Saint Petersburg was the capital of Russia.');
  assert.equal(spb[0].id, 'st-petersburg');
  assert.equal(spb[0].cc, 'RU');
  assert.equal(placeById('st-petersburg').name, 'St. Petersburg');
  assert.deepEqual(ids('St Peter prayed in Rome.'), ['rome']); // a saint, not a city
});

test('the display name can be the modern one while the id keeps the old spelling', () => {
  assert.equal(placeById('kiev').name, 'Kyiv');
  assert.deepEqual(ids('Kyiv was called Kiev by the Vikings.'), ['kiev']);
});

test('same-named towns: one per country, best first, in story order; the anchor is the written word', () => {
  const found = findPlaces('The ship sailed from Caffa to Messina.');
  assert.deepEqual(found.map((c) => [c.id, c.at, c.surface]), [['caffa', 4, 'Caffa'], ['messina', 6, 'Messina']]);
  const lon = findPlaces('London, Canada, is a city in Ontario.');
  assert.deepEqual(lon.map((c) => c.id), ['london', 'london-ca', 'ca']);
  assert.equal(lon[1].cc, 'CA');
  assert.ok(findPlaces('Alexander the Great founded Alexandria in Egypt.').filter((c) => c.name === 'Alexandria').length <= 3);
});

test('regions and countries come with what a region cue needs', () => {
  assert.deepEqual(ids('The Roman Empire fell in 476 AD.'), ['roman-empire']);
  assert.equal(placeById('roman-empire').kind, 'region');
  const es = findPlaces('Spain and Portugal signed a treaty.');
  assert.deepEqual(es.map((c) => c.id), ['es', 'pt']);
  assert.ok(es.every((c) => c.kind === 'country' && c.country));
});
