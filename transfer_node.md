# T000089 → H000089 Transfer Audit

## Must-align matrix

| Contract | Canonical Python | Web port | Status |
|---|---|---|---|
| Slug/title | `brown-peterson-task` / Brown-Peterson Task | Same | Aligned |
| Practice | 3-s/step-3 then 6-s/step-4; feedback | Same | Aligned |
| Scored schedule | 8 × 6; every interval once per block | Same | Aligned |
| Decrement balance | 3 × step-3 and 3 × step-4 per block; interval crossed evenly | Same deterministic rule | Aligned |
| Materials | Unique consonant trigrams and 300–999 starting numbers; adjacent trigrams disjoint | Same precompiled constraints with `PythonRandom` | Aligned |
| Trial order | Encode → filled retention → serial recall → practice feedback → ITI | Same | Aligned |
| Encoding | 1.5 s; trigram, number, decrement | Same | Aligned |
| Filled retention | 3/6/9/12/15/18 s; neutral dot plus 2-Hz WAV | Same asset and scheduled truncation | Aligned |
| Recall | Three consonant keys under one shared 15-s deadline | Dynamic remaining deadline; later positions skipped after timeout | Aligned |
| Scoring | Serial-position correctness, exact recall only if complete, timeout branch | Same | Aligned |
| Reduced output | One logical trial per row with factors, responses, RTs, completion and outcome | Same semantic fields in trial state | Aligned |

## Intentional browser differences

- The shared browser shell owns registration, preflight, fullscreen policy, force quit, and CSV download UI.
- Hardware/serial trigger transport is absent; event codes remain configured and attached to task stages for audit.
- Browser audio playback is subject to the shared preflight/user-gesture policy. The generated 18-s mono 2-Hz WAV is otherwise byte-identical to the canonical asset.
- Browser text uses the available system fallback when SimHei is unavailable.
- PsychoPy `wrapWidth` values expressed in visual-angle units are converted to explicit browser pixel widths so Chinese instructions retain the same readable line structure.
- No preview-length override is applied in the committed default config. Browser tests may intercept config values to shorten test-only execution without changing the repository task contract.

## Framework boundary

- `main.ts` only loads config and compiles instructions, practice, blocks, breaks, and completion.
- `src/run_trial.ts` expresses the stable phase sequence and final scoring with `TrialBuilder` primitives.
- `src/utils.ts` contains only task-specific deterministic schedule/material generation and summary logic.
- Export, keyboard capture, audio, preflight, and app-shell behavior remain in `psyflow-web`.
