// Regenerates rendered/*.png and rendered/manifest.json, used by tests/e2e/tracking.spec.js.
// Each photo is a render of a rigged hand model posed at exact joint angles, so the
// true PIP and DIP bend of every finger is known. Run with: npm run fixtures:hands
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { serve } from '../../server.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.FIXTURE_OUT || path.join(DIR, 'rendered');

// Joint bends in degrees (0 = straight). view turns the hand in front of the camera:
// roll 180 points the fingers up, yaw turns it from side-on (0) towards palm-on (±90).
// Every photo uses a dark background and a tight frame, which the tracker finds hands in
// far more reliably than a light one.
const fist = { mcp: 70, pip: 100, dip: 65 };
const crimp = { mcp: 20, pip: 90, dip: 10 };
const all = a => ({ index: a, middle: a, ring: a, little: a });
const POSES = [
  // One finger bending, palm turned towards the camera: the bend is partly towards the lens.
  { id: 'right-middle-straight', hand: 'right', finger: 'middle', fingers: {}, view: { roll: 180, yaw: -50 } },
  { id: 'right-middle-pip30', hand: 'right', finger: 'middle', fingers: { middle: { pip: 30, dip: 15 } }, view: { roll: 180, yaw: -50 } },
  { id: 'right-middle-pip60', hand: 'right', finger: 'middle', fingers: { middle: { mcp: 10, pip: 60, dip: 30 } }, view: { roll: 180, yaw: -40 } },
  { id: 'right-middle-pip60-side', hand: 'right', finger: 'middle', fingers: { middle: { mcp: 10, pip: 60, dip: 30 } }, view: { roll: 180, yaw: 20 } },
  { id: 'left-ring-pip80', hand: 'left', finger: 'ring', fingers: { ring: { mcp: 15, pip: 80, dip: 25 } }, view: { roll: 180, yaw: 50 } },
  { id: 'left-index-pip45', hand: 'left', finger: 'index', fingers: { index: { mcp: 10, pip: 45, dip: 40 } }, view: { roll: 180, yaw: 50 } },
  { id: 'right-little-pip70', hand: 'right', finger: 'little', fingers: { little: { mcp: 10, pip: 70, dip: 35 } }, view: { roll: 180, yaw: -50 } },
  // Test positions from the app: open hand, half crimp, full fist, lumbrical split.
  { id: 'right-openhand', hand: 'right', finger: 'middle', fingers: all({ mcp: 30, pip: 40, dip: 50 }), view: { roll: 180, yaw: -40 } },
  { id: 'right-halfcrimp', hand: 'right', finger: 'middle', fingers: all(crimp), view: { roll: 180, yaw: -20 } },
  { id: 'left-halfcrimp', hand: 'left', finger: 'ring', fingers: all(crimp), view: { roll: 180, yaw: 20 } },
  { id: 'right-fist', hand: 'right', finger: 'middle', fingers: all(fist), view: { roll: 180, yaw: -20 } },
  { id: 'left-fist', hand: 'left', finger: 'ring', fingers: all(fist), view: { roll: 180, yaw: 20 } },
  { id: 'left-middle-lumbrical', hand: 'left', finger: 'middle', fingers: { index: fist, ring: fist, little: fist }, view: { roll: 180, yaw: 40 } },
].map(p => ({ bg: 0x3a4a5a, frame: 0.9, ...p }));

const server = await serve(0);
const { port } = server.address();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', e => { console.error(e); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${port}/tests/fixtures/hands/render.html`);
await page.waitForFunction(() => window.rendererReady);

const manifest = [];
for (const pose of POSES) {
  const { png, truth } = await page.evaluate(p => window.renderPose(p), pose);
  const file = `${pose.id}.png`;
  fs.writeFileSync(path.join(OUT, file), Buffer.from(png.split(',')[1], 'base64'));
  const t = truth[pose.finger];
  manifest.push({ file, hand: pose.hand, finger: pose.finger, pip: Math.round(t.pip * 10) / 10, dip: Math.round(t.dip * 10) / 10, truth: 'exact', pose });
  console.log(`${file}: ${pose.finger} PIP ${t.pip.toFixed(1)}°, DIP ${t.dip.toFixed(1)}°`);
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
await browser.close();
server.close();
