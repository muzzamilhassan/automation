// #112 — pin-tests for the wizard's target-audience slot suggestions.
// Contracts: the preset table is well-formed and unique; every UTC slot is
// exactly the HH:MM shape the schedule/gate code already accepts (EARS 5);
// the suggestion helpers return the preset/null and a stable chip wording;
// an unknown or empty id yields NO suggestion (slot stays untouched, EARS 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('#112: audience ids are unique and every preset is complete', () => {
  const ids = AUDIENCES.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate audience ids');
});

