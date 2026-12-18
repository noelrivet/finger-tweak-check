import { test } from 'node:test';
import assert from 'node:assert/strict';
import { triage, plan, factors, makeDay, clearMeasurements } from '../logic.js';

const state = (o = {}) => ({ p: { units: 'metric', ...o.p }, h: { zones: [], grips: [], ...o.h }, rf: o.rf || [], t: o.t || {} });
const fixedDay = n => `day ${n}`;
const surgeon = /See a hand surgeon now/;

// A classic pulley injury: sudden pop in a crimp, pain at A2.
const pulleyCase = (extra = {}) => state({
  h: { onset: 'sudden', pop: 'yes', grips: ['crimp'], zones: ['a2'], ...extra.h },
  t: extra.t, p: extra.p });

test('grade IV pulley rupture tells the user to see a hand surgeon', () => {
  const S = pulleyCase({ t: { bow: { seen: 'yes' } } });
  const r = triage(S);
  assert.equal(r.ranked[0].id, 'pulley');
  assert.equal(r.grade, 4);
  const pl = plan(r, S, fixedDay);
  assert.equal(pl.lvl, 4);
  assert.match(pl.P[0].items[0], surgeon);
  assert.doesNotMatch(pl.P[0].items[0], /ring splint/);
});

test('grade II and III pulley injuries get the splint advice, not surgery', () => {
  for (const [S, grade] of [
    [pulleyCase(), 2],
    [pulleyCase({ h: { swell: 'marked' }, t: { crimp: { pain: 7 } } }), 3]]) {
    const r = triage(S);
    assert.equal(r.grade, grade);
    const first = plan(r, S, fixedDay).P[0].items[0];
    assert.match(first, /ring splint/);
    assert.doesNotMatch(first, surgeon);
  }
});

test('"Not sure" on the bowstring check does not raise the grade', () => {
  const base = state({ h: { onset: 'sudden', grips: ['crimp'], zones: ['a2'] } });
  const unsure = state({ h: base.h, t: { bow: { seen: 'unsure' } } });
  assert.equal(triage(base).grade, 1);
  assert.equal(triage(unsure).grade, 1);
  assert.equal(triage(state({ h: base.h, t: { bow: { seen: 'yes' } } })).grade, 4);
});

test('mild swelling alone stays grade I; clear swelling is grade II', () => {
  const h = { onset: 'sudden', grips: ['crimp'], zones: ['a2'] };
  assert.equal(triage(state({ h: { ...h, swell: 'none' } })).grade, 1);
  assert.equal(triage(state({ h: { ...h, swell: 'mild' } })).grade, 1);
  assert.equal(triage(state({ h: { ...h, swell: 'marked' } })).grade, 2);
});

test('a 0/10 pain rating counts as an answer, not as missing', () => {
  // Crimp 0 and open 4: open hurts more, which points towards a lumbrical tear.
  const S = state({ t: { crimp: { pain: 0 }, open: { pain: 4 } } });
  const why = triage(S).ranked.find(x => x.id === 'lumb').why;
  assert.ok(why.includes('open hand hurts more than crimp'));
  // And a missing crimp rating must not be treated as 0.
  const none = state({ t: { open: { pain: 4 } } });
  assert.ok(!triage(none).ranked.find(x => x.id === 'lumb').why.includes('open hand hurts more than crimp'));
});

test('red flags are raised for the fingertip, bowstring and loose joint', () => {
  const r = triage(state({ t: { fdp: { can: 'no' }, bow: { seen: 'yes' }, side: { lax: 'yes' } } }));
  assert.equal(r.flags.length, 3);
});

test('clearMeasurements drops camera angles but keeps typed answers', () => {
  const t = {
    fist: { injured: { pip: 90, dip: 70, mcp: 80 }, healthy: { pip: 105, dip: 80, mcp: 85 }, pain: 3 },
    ext: { injured: { pip: 12, dip: 3, mcp: 0 } },
    bow: { seen: 'no' }};
  assert.deepEqual(clearMeasurements(t), { fist: { pain: 3 }, bow: { seen: 'no' } });
  assert.deepEqual(clearMeasurements(undefined), {});
});

test('angle deficits are only scored when both hands were measured', () => {
  const both = state({ t: { fist: { injured: { pip: 80 }, healthy: { pip: 105 } } } });
  assert.equal(Math.round(triage(both).flexDef), 25);
  const cleared = state({ t: clearMeasurements(both.t) });
  assert.equal(triage(cleared).flexDef, null);
});

test('timeline multiplier grows with age and previous injury, capped at 1.6', () => {
  assert.equal(factors(state({ p: { age: 25 } })).m, 1);
  assert.ok(Math.abs(factors(state({ p: { age: 45, prior: 'yes' } })).m - 1.35) < 1e-9);
  assert.equal(factors(state({ p: { age: 60, prior: 'yes', years: 1, weight: 100, height: 170 }, h: { days: 30 } })).m, 1.6);
});

test('makeDay counts from the day of the injury', () => {
  const now = new Date(2026, 0, 20, 9);
  const day = makeDay(state({ h: { days: 5 } }), now);
  assert.equal(day(5), makeDay(state(), now)(0));
});
