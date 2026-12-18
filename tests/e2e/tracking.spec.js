// Tracking accuracy: feeds hand photos with known joint angles through the app's own
// photo upload and hand tracker, then compares the PIP and DIP bends the app saves with
// the truth. See tests/fixtures/hands/README.md for where the photos come from.
//
// The tracker is not yet as accurate as the README's "roughly ±10°", so this test does not
// demand a fixed accuracy. It checks that accuracy never gets worse than the recorded
// baseline, and writes a report on every run so changes can be followed over time.
// After a change that improves tracking, record the new baseline with:
//   UPDATE_BASELINE=1 npx playwright test tracking
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { openWithState, savedState, stubExternal, waitForTracker, uploadPhoto } from './helpers.mjs';

const ROOT = path.resolve('tests/fixtures/hands');
const SETS = ['rendered', 'photos'];
const FIXTURES = SETS.flatMap(set => JSON.parse(fs.readFileSync(path.join(ROOT, set, 'manifest.json'), 'utf8'))
  .map(f => ({ ...f, set, key: `${set}/${f.file}#${f.finger}` })));
const BASELINE_FILE = path.join(ROOT, 'baseline.json');
const BASELINE = fs.existsSync(BASELINE_FILE) ? JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) : null;

// How much worse than the baseline one joint, or the average, may get before the test fails.
// Covers small run-to-run differences in the tracker between machines.
const SLACK_JOINT = 6;
const SLACK_MEAN = 2;

const err = (got, want) => got == null || want == null ? null : Math.abs(got - want);
const mean = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const r1 = n => n == null ? 'n/a' : `${n.toFixed(1)}°`;

test('hand tracker accuracy on photos with known angles', async ({ page }, info) => {
  test.setTimeout(300_000);
  await stubExternal(page);
  await openWithState(page, { step: 3, agreed: true, p: { units: 'metric', finger: 'middle', hand: 'right' }, h: { zones: [], grips: [] }, rf: [], t: {} });
  await waitForTracker(page);

  const rows = [];
  for (const fx of FIXTURES) {
    // Choose the hand and finger on step 2, as a user would, then return to the camera tests.
    const s = await savedState(page);
    if (s.p.finger !== fx.finger || s.p.hand !== fx.hand) {
      await page.locator('nav button[data-step="1"]').click();
      if (s.p.hand !== fx.hand) await page.locator(`button[data-p="p.hand"][data-v="${fx.hand}"]`).click();
      if (s.p.finger !== fx.finger) await page.locator(`button[data-p="p.finger"][data-v="${fx.finger}"]`).click();
      await page.locator('nav button[data-step="3"]').click();
      await waitForTracker(page);
    }
    const box = await uploadPhoto(page, 'fist', 'injured', path.join(ROOT, fx.set, fx.file));
    const found = /°/.test(await box.innerText());
    const got = found ? (await savedState(page)).t.fist.injured : {};
    rows.push({ key: fx.key, set: fx.set, truth: fx.truth, finger: fx.finger, truePip: fx.pip, trueDip: fx.dip,
      found, pip: got.pip ?? null, dip: got.dip ?? null,
      pipErr: err(got.pip, fx.pip), dipErr: err(got.dip, fx.dip) });
  }

  const summary = Object.fromEntries(SETS.map(set => {
    const rs = rows.filter(r => r.set === set);
    return [set, { found: rs.filter(r => r.found).length, total: rs.length, meanError: mean(rs.flatMap(r => [r.pipErr, r.dipErr])) }];
  }));

  const report = [
    '| Photo | Finger | Truth | PIP true | PIP measured | DIP true | DIP measured |', '|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.key.split('#')[0]} | ${r.finger} | ${r.truth} | ${r1(r.truePip)} | ${r.found ? `${r1(r.pip)} (off ${r1(r.pipErr)})` : 'no hand found'} | ${r1(r.trueDip)} | ${r.found ? `${r1(r.dip)} (off ${r1(r.dipErr)})` : '–'} |`),
    '', ...SETS.map(set => `**${set}**: hand found in ${summary[set].found} of ${summary[set].total}, mean error ${r1(summary[set].meanError)}` +
      (BASELINE?.summary?.[set] ? ` (baseline ${r1(BASELINE.summary[set].meanError)}, ${BASELINE.summary[set].found} found)` : '')),
  ].join('\n');
  console.log(`\n${report}\n`);
  await info.attach('tracking-accuracy.md', { body: report, contentType: 'text/markdown' });
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/tracking-accuracy.json', JSON.stringify({ summary, rows }, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Hand tracking accuracy\n\n${report}\n\n`);

  if (process.env.UPDATE_BASELINE || !BASELINE) {
    const round = n => n == null ? null : Math.round(n * 10) / 10;
    fs.writeFileSync(BASELINE_FILE, JSON.stringify({
      summary: Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, { ...v, meanError: round(v.meanError) }])),
      rows: Object.fromEntries(rows.map(r => [r.key, { found: r.found, pip: round(r.pip), dip: round(r.dip), pipErr: round(r.pipErr), dipErr: round(r.dipErr) }])),
    }, null, 2) + '\n');
    console.log(`Wrote ${path.relative(process.cwd(), BASELINE_FILE)}`);
    if (!BASELINE && process.env.CI) throw new Error('No tracking baseline is committed. Run UPDATE_BASELINE=1 npx playwright test tracking and commit it.');
    return;
  }

  for (const r of rows) {
    const b = BASELINE.rows[r.key];
    if (!b) continue; // a new photo: it joins the checks once the baseline is updated
    if (b.found) expect.soft(r.found, `${r.key}: the tracker no longer finds the hand`).toBe(true);
    if (!r.found) continue;
    if (b.pipErr != null) expect.soft(r.pipErr, `${r.key}: PIP now off by ${r1(r.pipErr)}, baseline ${r1(b.pipErr)}`).toBeLessThanOrEqual(b.pipErr + SLACK_JOINT);
    if (b.dipErr != null) expect.soft(r.dipErr, `${r.key}: DIP now off by ${r1(r.dipErr)}, baseline ${r1(b.dipErr)}`).toBeLessThanOrEqual(b.dipErr + SLACK_JOINT);
  }
  for (const set of SETS) {
    const b = BASELINE.summary[set]; if (!b) continue;
    expect.soft(summary[set].meanError, `${set}: mean error ${r1(summary[set].meanError)}, baseline ${r1(b.meanError)}`).toBeLessThanOrEqual(b.meanError + SLACK_MEAN);
  }
});
