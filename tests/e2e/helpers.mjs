// Shared helpers for the end-to-end tests.
import { expect } from '@playwright/test';

export const STORAGE_KEY = 'ftc1';

// Starts the app with a saved state, as if the user had already answered some steps.
export async function openWithState(page, state) {
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem('e2e-seeded')) { localStorage.setItem(key, value); sessionStorage.setItem('e2e-seeded', '1'); }
  }, [STORAGE_KEY, JSON.stringify(state)]);
  await page.goto('/');
}

export const savedState = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), STORAGE_KEY);

// Keeps the tests hermetic: the page asks Google Fonts for its typeface, which CI should not depend on.
export async function stubExternal(page) {
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, route =>
    route.fulfill({ status: 200, contentType: route.request().url().includes('css') ? 'text/css' : 'font/woff2', body: '' }));
}

// Collects console errors and uncaught exceptions so a test can assert there were none.
// MediaPipe's WebAssembly runtime prints its start-up notes on stderr, which the browser
// reports as console errors. These are expected and harmless.
const BENIGN = [/^INFO: /];
export function watchErrors(page) {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !BENIGN.some(re => re.test(m.text()))) errors.push(`console: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', r => errors.push(`request failed: ${r.url()} (${r.failure()?.errorText})`));
  return errors;
}

export async function waitForTracker(page) {
  await expect(page.locator('#hls')).toHaveText('Hand tracker ready.', { timeout: 60_000 });
}

// Uploads a photo through the test's "Library" button, the same path a user takes.
export async function uploadPhoto(page, testId, slot, file) {
  const box = page.locator(`#m-${testId}-${slot}`);
  await box.evaluate(el => { el.textContent = ''; }); // so an earlier result can't satisfy the wait below
  await page.locator(`input[data-cap="${testId}|${slot}"]:not([capture])`).setInputFiles(file);
  await expect(box).toHaveText(/°|No hand found|could not start/, { timeout: 30_000 });
  return box;
}
