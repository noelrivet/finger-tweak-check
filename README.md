# Finger tweak check

A mobile-friendly web app that helps climbers work out which finger injury they most likely have, and builds a phased recovery and strengthening plan around their own profile.

**Educational only. It does not diagnose anything.** Only a clinician can confirm a pulley, tendon or joint injury, usually with ultrasound.

## What it does

1. **Red-flag screen:** signs that need a doctor straight away (the fingertip won't bend, deformity, numbness, infection, and so on).
2. **Profile:** age, height, weight, years climbing, max grade, hangboard experience, previous injury, hand and finger.
3. **History:** how it started, pop, grip type, swelling, bruising, stiffness, and a tap map of where it hurts on a drawn hand.
4. **Camera tests:** full fist, straightening, fingertip-only bend, lumbrical stress, open-hand and half-crimp presses, side stress and a bowstring check. MediaPipe Hand Landmarker runs on the device and measures the PIP and DIP joint angles, then compares the sore hand with the other one.
5. **Result:** a weighted scoring model ranks pulley injury, lumbrical tear, flexor tendon strain, PIP capsulitis and collateral ligament sprain. It shows a confidence level, an estimated grade or severity and red flags.
6. **Recovery plan:** five dated phases. Base timelines come from the literature, for example Schöffl et al. 2003 for pulleys. They are scaled by age, BMI, weight, training age, previous injury and time since the injury. Hangboard loads are worked out from bodyweight, and the climbing ladder starts from the user's grade.
7. **Sources:** the studies behind each rule.

## Run it

It's a static site with no build step and no server code. Serve the folder over HTTPS (or `localhost`) so the camera works:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

On GitHub Pages or any static host, the **Live** button uses the camera directly. Inside a Claude artifact, live camera is blocked, so "Take photo" opens the phone's camera app instead.

## Tests

```bash
npm ci
npx playwright install chromium
npm test                # unit tests, then the end-to-end tests
npm run test:e2e        # end-to-end only
```

- **End to end** (`tests/e2e/`): Playwright on a Pixel 7 viewport walks every step, uploads a hand photo, checks that the tracker loads and measures it, and fails on any console error or sideways scrolling.
- **Tracking accuracy** (`tests/e2e/tracking.spec.js`): runs the app's tracker on hand photos with known joint angles (`tests/fixtures/hands/`) and fails if accuracy drops below the recorded baseline. Each CI run posts an accuracy table in the job summary.
- **Unit tests**: any `*.test.js` file, run with `node --test`.

CI runs all of them on every pull request, and the Pages deploy waits for them.

## Layout

| Path | What |
|---|---|
| `index.html` | The whole app: UI, triage model and plan generator |
| `mp/vision_bundle.mjs`, `mp/vision_wasm_internal.*` | `@mediapipe/tasks-vision` 1.4.0 runtime (Apache 2.0, see `mp/MEDIAPIPE-LICENSE`) |
| `mp/hand_landmarker.task` | MediaPipe hand landmark model (float16, v1) |

Photos never leave the device. Answers are stored in the browser's `localStorage` only.

## Limits

- Joint angles from a single photo are estimates, accurate to roughly ±10°.
- The triage weights and the personal timeline multipliers are rules of thumb based on the published clinical signs. They have not been validated against diagnosed cases.
