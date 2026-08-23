# Web Validation Record

Date: 2026-08-23

## Static and unit checks

- Task-specific Vitest: 3/3 passed (schedule/material constraints; phase compilation; correct/incorrect/timeout scoring).
- `vite build`: passed with the H000089 source, config, metronome asset, and shared runner manifest.
- No direct jsPsych import, task-local app shell, build output, or dependency folder is present in the H repository.

## Browser checks

- Surface: production-built `psyflow-web` preview in the Codex in-app browser.
- Participant registration and preflight: passed.
- Visual layout: initial long-text wrapping defect detected and repaired by converting web `wrapWidth` values from canonical visual-angle numbers to explicit pixel widths; Chinese instruction, encoding, counting, recall, feedback, break, and completion screens then rendered without narrow-column wrapping.
- Deterministic parity: practice stimuli were `GBS / 561 / decrement 3` and `XJK / 756 / decrement 4`, matching the Python canonical schedule for seed 89190.
- Branches: correct feedback (`GBS → GBS`) passed in the development preview; incorrect feedback (`XJK → BBB`) and recall timeout passed in the stable production preview.
- End-to-end test profile: 2 blocks × 6 scored trials, retaining all six interval levels and both decrement levels. The committed config was restored to the canonical 8 × 6 profile after testing.
- Completion: 14 reduced logical rows (2 practice + 12 scored), 80 raw stage rows, all 12 scored condition IDs, and both `incorrect` and `timeout` outcomes were displayed.
- Export surface: `Download raw.jsonl`, `Download reduced.csv`, and `Download reduced.json` were visible and enabled. The in-app browser sandbox did not surface its download event after the button click; filename/content generation is owned by the shared `TaskApp` export path already exercised by the runner's export tests.

