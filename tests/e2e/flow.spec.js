// Walks the whole app on a phone, the way a climber would use it, and checks that every
// step renders, the hand tracker loads and measures a photo, answers persist, and the
// page logs no errors along the way.
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { savedState, stubExternal, watchErrors, waitForTracker, uploadPhoto } from './helpers.mjs';

const PHOTO = path.resolve('tests/fixtures/hands/photos/fist.jpg');

// The phone viewport must never scroll sideways.
async function expectNoSidewaysScroll(page, step) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect.soft(scroll, `step "${step}" is wider than the screen`).toBeLessThanOrEqual(width);
}

const heading = page => page.locator('#app h2').first();
const pill = (page, key, value) => page.locator(`button[data-p="${key}"][data-v="${value}"]`);
const next = (page, name = 'Next') => page.locator('#app button[data-go="1"]', { hasText: name });

test.beforeEach(async ({ page }) => { await stubExternal(page); });

test('walks every step from start to sources without errors', async ({ page, context }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');

  // 1. Start: the disclaimer must be accepted before anything else unlocks.
  await expect(heading(page)).toHaveText('Sore finger after climbing?');
  await expect(next(page, 'Start')).toBeDisabled();
  await expect(page.locator('nav button[data-step="1"]')).toBeDisabled();
  await expectNoSidewaysScroll(page, 'Start');
  await page.locator('#agree').check();
  await expect(next(page, 'Start')).toBeEnabled();
  await next(page, 'Start').click();

  // 2. About you
  await expect(heading(page)).toHaveText('About you');
  await expectNoSidewaysScroll(page, 'About you');
  await page.locator('#p\\.age').fill('31');
  await page.locator('#p\\.height').fill('178');
  await page.locator('#p\\.weight').fill('68');
  await page.locator('#p\\.years').fill('5');
  await page.locator('#p\\.grade').selectOption('5');
  await page.locator('#p\\.days').fill('3');
  await pill(page, 'p.board', 'some').click();
  await pill(page, 'p.prior', 'no').click();
  await pill(page, 'p.hand', 'right').click();
  await pill(page, 'p.finger', 'ring').click();
  await expect(pill(page, 'p.finger', 'ring')).toHaveAttribute('aria-pressed', 'true');
  expect((await savedState(page)).p).toMatchObject({ age: 31, height: 178, weight: 68, years: 5, grade: '5', days: 3, board: 'some', prior: 'no', hand: 'right', finger: 'ring' });
  await next(page).click();

  // 3. What happened
  await expect(heading(page)).toHaveText('What happened');
  await expectNoSidewaysScroll(page, 'What happened');
  await pill(page, 'h.onset', 'sudden').click();
  await pill(page, 'h.pop', 'no').click();
  await pill(page, 'h.grips', 'crimp').click();
  await page.locator('#h\\.days').fill('4');
  await page.locator('#h\\.rest').fill('3');
  await expect(page.locator('#h\\.rest-v')).toHaveText('3');
  await pill(page, 'h.swell', 'mild').click();
  await pill(page, 'h.bruise', 'no').click();
  await pill(page, 'h.stiff', 'no').click();
  await page.locator('#hmap [data-z="a2"]').first().click();
  await expect(page.locator('#zl')).toContainText('A2');
  expect((await savedState(page)).h).toMatchObject({ onset: 'sudden', grips: ['crimp'], days: 4, rest: 3, swell: 'mild', zones: ['a2'] });
  await next(page).click();

  // 4. Camera tests: the tracker loads from the site's own files and measures a photo.
  await expect(heading(page)).toHaveText('Camera tests');
  await waitForTracker(page);
  await expectNoSidewaysScroll(page, 'Camera tests');
  const injured = await uploadPhoto(page, 'fist', 'injured', PHOTO);
  await expect(injured).toContainText('Middle joint (PIP) bend');
  await expect(page.locator('#c-fist-injured')).toBeVisible();
  const healthy = await uploadPhoto(page, 'fist', 'healthy', PHOTO);
  await expect(healthy).toContainText('(other hand)');
  const t = (await savedState(page)).t.fist;
  for (const slot of ['injured', 'healthy']) {
    expect(t[slot].pip, `fist ${slot} PIP`).toBeGreaterThan(60);
    expect(t[slot].pip, `fist ${slot} PIP`).toBeLessThan(130);
  }
  await page.locator('#t\\.fist\\.pain').fill('2');
  await pill(page, 't.fdp.can', 'ok').click();
  await pill(page, 't.side.lax', 'no').click();
  await pill(page, 't.bow.seen', 'no').click();
  await next(page, 'See my result').click();

  // 5. Result
  await expect(page.locator('#app .hero .big')).not.toBeEmpty();
  await expect(page.locator('#app .bar')).toHaveCount(5);
  await expectNoSidewaysScroll(page, 'Result');
  await next(page, 'Build my recovery plan').click();

  // 6. Recovery plan
  await expect(heading(page)).toHaveText('Your recovery plan');
  await expect(page.locator('#app section.phase')).toHaveCount(5);
  await expectNoSidewaysScroll(page, 'Recovery plan');
  await page.locator('#copy').click();
  await expect(page.locator('#copied')).toHaveText('Copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Finger tweak check: recovery plan');
  await next(page, 'Sources').click();

  // 7. Sources
  await expect(heading(page)).toHaveText('Sources and limits');
  expect(await page.locator('#app ol.src li a[href^="https://"]').count()).toBeGreaterThan(5);
  await expectNoSidewaysScroll(page, 'Sources');

  // Answers survive a reload, and Start over clears them.
  await page.reload();
  await expect(heading(page)).toHaveText('Sources and limits');
  expect((await savedState(page)).p.finger).toBe('ring');
  await page.locator('#reset').click();
  await expect(heading(page)).toHaveText('Sore finger after climbing?');
  expect((await savedState(page)).agreed).toBe(false);

  expect(errors, 'console errors, page errors or failed requests').toEqual([]);
});

test('step bar lets you move back and forth once the disclaimer is accepted', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.locator('#agree').check();
  const nav = page.locator('nav#nav button');
  await expect(nav).toHaveCount(7);
  for (const [i, name] of [[1, 'About you'], [2, 'What happened'], [6, 'Sources and limits'], [0, 'Sore finger after climbing?']]) {
    await nav.nth(i).click();
    await expect(nav.nth(i)).toHaveClass(/\bon\b/);
    await expect(heading(page)).toHaveText(name);
  }
  expect(errors).toEqual([]);
});

test('the result and plan render with no answers at all', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.locator('#agree').check();
  await page.locator('nav button[data-step="4"]').click();
  await expect(page.locator('#app .hero .big')).not.toBeEmpty();
  await page.locator('nav button[data-step="5"]').click();
  await expect(page.locator('#app section.phase')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('a photo with no hand in it gets a clear retry message', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('ftc1', JSON.stringify({ step: 3, agreed: true, p: { units: 'metric' }, h: { zones: [], grips: [] }, rf: [], t: {} })));
  await page.reload();
  await waitForTracker(page);
  // A plain grey picture made on the fly.
  const blank = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 400;
    const g = c.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, 400, 400); return c.toDataURL('image/png').split(',')[1]; });
  await page.locator('input[data-cap="ext|injured"]:not([capture])').setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: Buffer.from(blank, 'base64') });
  await expect(page.locator('#m-ext-injured')).toContainText('No hand found');
  expect(errors).toEqual([]);
});
