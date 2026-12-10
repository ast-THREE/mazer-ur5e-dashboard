import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateData, summarize, buildAttempts, placementSeries, filterAttempts, escapeHtml, toCsv } from '../src/retail/model.js';
const data = JSON.parse(readFileSync(new URL('../src/static/data.json', import.meta.url)));

test('fixture has the pinned provenance and independently calculated recorded totals', () => {
  validateData(data);
  assert.equal(data.source.revision, 'c368d59dc379f4cb49813c257afad15641a225b0');
  const totals = summarize(data);
  assert.deepEqual({ scenarios: totals.scenarios, verified: totals.verified, completed: totals.completed, placements: totals.placements }, { scenarios: 3, verified: 3, completed: 4, placements: 9 });
  assert.ok(Math.abs(totals.meanError - 1.7261746829598743) < 1e-10);
  const byEvents = data.scenarios.flatMap(s => s.events).filter(e => e.event === 'completed');
  assert.equal(byEvents.length, 4);
  assert.equal(byEvents.reduce((n, e) => n + e.placed.length, 0), 9);
});

test('a replay rejection never overwrites a completion or leaks into its timeline', () => {
  const rows = buildAttempts(data);
  assert.equal(rows.length, 16);
  assert.equal(rows.filter(r => r.status === 'completed').length, 4);
  assert.equal(rows.filter(r => r.status === 'stopped').length, 1);
  assert.equal(rows.filter(r => r.status === 'rejected').length, 11);
  const sameID = rows.filter(r => r.id === 'retail-demo');
  assert.deepEqual(sameID.map(r => r.status), ['completed', 'rejected']);
  assert.notEqual(sameID[0].key, sameID[1].key);
  assert.equal(sameID[0].events.at(-1).event, 'completed');
  assert.equal(sameID[1].events.length, 1);
  assert.equal(sameID[1].items.length, 0); // rejected payload was not recorded
});

test('chart counts the recorded placed events, retains split-order continuity and uses sim time', () => {
  const nominal = placementSeries(data.scenarios[0]);
  assert.equal(nominal.start, 11.976);
  assert.equal(nominal.end, 101.17);
  assert.equal(nominal.placements.length, 3);
  assert.ok(Math.abs(nominal.placements[0].elapsed - 18.175) < 1e-10);
  const split = placementSeries(data.scenarios[2]);
  assert.equal(split.placements.length, 3);
  assert.deepEqual(split.placements.map(p => p.count), [1, 2, 3]);
  assert.ok(Math.abs(split.points.at(-1).x - 104.196) < 1e-10);
});

test('combined filters search human product names and reasons, and sort chronologically', () => {
  const rows = buildAttempts(data);
  assert.equal(filterAttempts(rows, { search: '  cereal BOX ', status: 'completed' }, data.catalog).length, 3);
  assert.equal(filterAttempts(rows, { scenario: 'split', status: 'completed' }).length, 2);
  assert.equal(filterAttempts(rows, { search: 'already accepted', status: 'rejected' }).length, 4);
  const asc = filterAttempts(rows, { ascending: true });
  assert.ok(asc[0].unix <= asc.at(-1).unix);
  assert.equal(filterAttempts(rows, { search: 'no-such-order' }).length, 0);
});

test('invalid schema, missing measurements and unknown products fail before rendering', () => {
  for (const mutate of [d => d.schemaVersion = 2, d => d.scenarios[0].placed.cereal_box.position_error_mm = -1, d => d.scenarios[0].events[0].sim_time_s = NaN, d => d.scenarios[0].orders[0].items.push('unknown'), d => d.scenarios.push(d.scenarios[0]), d => d.catalog.tea_box.color = 'url(javascript:evil)']) {
    const invalid = structuredClone(data); mutate(invalid);
    assert.throws(() => validateData(invalid), /Invalid dataset/);
  }
});

test('empty datasets have explicit zero totals and no invented chart points', () => {
  const empty = structuredClone(data); empty.scenarios = [];
  validateData(empty);
  assert.deepEqual(summarize(empty), { scenarios: 0, verified: 0, completed: 0, placements: 0, meanError: null });
  assert.equal(buildAttempts(empty).length, 0);
  assert.equal(placementSeries(undefined).points.length, 0);
});

test('external strings are HTML-escaped and CSV protects quotes, multiline cells and formulas', () => {
  assert.equal(escapeHtml('<img onerror="x">&'), '&lt;img onerror=&quot;x&quot;&gt;&amp;');
  const csv = toCsv([{ id: '=CMD()', scenario: 'x', items: [], status: 'rejected', end: null, reason: 'a,"b"\nline', unix: 0 }], {});
  assert.ok(csv.includes('"\'=CMD()"'));
  assert.ok(csv.includes('"a,""b""\nline"'));
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('1970-01-01T00:00:00.000Z'));
});
