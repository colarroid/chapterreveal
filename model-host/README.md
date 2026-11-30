# Model host

The offline models' files, served by their own small Vercel project
(models.reedark.com) so they aren't in every deployment of the app: 230 MB
each time kept Vercel's storage near full. This project deploys only when a
file in this folder changes (`ignoreCommand` in vercel.json).

- `listen-offline/models/onnx-community/moonshine-base-ONNX/`: Moonshine
  base (MIT, Useful Sensors), offline listening on every computer.
- `listen-offline/models/workmind/moonshine-streaming-small-ONNX/`: Moonshine
  v2 streaming small (MIT), for computers quick enough for it.
- `verse-match/model.onnx`: bge-small-en-v1.5 (MIT, BAAI), 8-bit, the verse
  finder.

The app reads them from `MODEL_HOST` in src/lib/model-sources.ts and keeps
them in the browser under the paths they had on the app's own site, so a
computer that has them already doesn't fetch them again. A changed model
goes under a new path, never over an old one: browsers keep the old file.
