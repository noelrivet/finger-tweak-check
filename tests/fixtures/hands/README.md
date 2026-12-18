# Hand photos with known angles

Used by `tests/e2e/tracking.spec.js` to measure how well the app's hand tracker reads PIP
(middle joint) and DIP (fingertip joint) bends. Each photo goes through the same upload
path a user takes, and the angles the app saves are compared with the truth.

## `rendered/`: exact angles

Renders of a rigged hand model posed at set joint bends, so the truth is exact. The truth in
`rendered/manifest.json` is worked out from the posed joint positions with the same formula
the app uses (180° minus the angle between the two bones, so 0° is straight).

- Model: the WebXR generic hand (`generic-hand-left.glb`, `generic-hand-right.glb`) from
  [immersive-web/webxr-input-profiles](https://github.com/immersive-web/webxr-input-profiles),
  under the W3C Software and Document License.
- To change or add poses, edit `POSES` in `generate.mjs`, then run `npm run fixtures:hands`
  and update the baseline (below).

## `photos/`: real hands, estimated angles

Photos of real hands from MediaPipe's own test images (`storage.googleapis.com/mediapipe-assets`,
Apache 2.0, see `mp/MEDIAPIPE-LICENSE`). Their angles are judged by eye (straight finger 0°,
fingers curled into a fist about 100°), so they are a rough check. A hidden fingertip has
`"dip": null` and is not scored.

To add your own: photograph a hand side-on, measure the joint with a goniometer or a
protractor app, add the file here and a line to `photos/manifest.json` with
`"truth": "measured"`.

## `baseline.json`

The accuracy recorded the last time the baseline was updated. The test fails if any joint
reads more than 6° further off than its baseline, if the mean error of a set rises by more
than 2°, or if the tracker stops finding a hand it used to find. After a change that improves
tracking, or after adding photos, record a new baseline and commit it:

```bash
UPDATE_BASELINE=1 npx playwright test tracking
```

## What the baseline shows (December 2026)

- Real photos: PIP within about 6° on straight fingers and fists, but DIP on a straight
  finger reads 33–36°, and one straight middle finger reads 26°.
- Rendered hands: mean error 21°. Bends towards the camera (palm facing the lens) are read
  far too small, a straight finger next to curled ones (the lumbrical test position) reads as
  bent by about 47°, and in 2 of 13 poses (a left half crimp and a left fist) no hand is found.
- The rendered hands are smooth and untextured, so they are harder than real skin. Treat
  their numbers as a trend to improve, not the tracker's true accuracy on people.
