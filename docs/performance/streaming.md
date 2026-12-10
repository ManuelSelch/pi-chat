# Streaming draft presentation

- Implemented: the transcript keeps a local visual draft, updated at most once per 50 ms. First content, session/run changes and finalization remain immediate; disconnect/unmount cancels pending presentation. SDK state, wire events and history are unchanged.
- [DOM acceptance scenarios](../../packages/pi-chat/src/web/features/chat/transcript/__test__/streaming-presentation.dom.test.tsx) cover bounded continuous updates, text/reasoning, authoritative finalization, session switching and cancellation; fake transport/time do not establish frame-rate budgets.

## Browser measurements

- [Raw evidence](streaming.json): three repetitions per workload, Apple M2 Max, Node 26.14.0, headless Chromium, uninstrumented production assets. Baseline: `acfe006c`; after: that revision plus dirty production changes, identified by source and entry-bundle SHA-256. Script fingerprints identify the diagnostic used for both runs.
- Synthetic runtime emits 16-character chunks for four seconds into the real Server/WebSocket/SDK/Chat path. Rich cases start with approximately 16 KB of repeated Markdown and code fences. Measurements include draining queued browser work; rates are targets, not provider observations.
- Medians below. Busy percentage is renderer main-thread task time / measured wall time, **not total machine CPU**. Frame gap is the median run's p95 animation-frame interval, not input latency.

| Workload | Task time before → after | Main-thread busy before → after | Frame gap before → after |
| --- | --- | --- | --- |
| Short plain text, 20 chunks/s | 225 → 199 ms | 5.6% → 4.9% | 16.7 → 16.7 ms |
| Rich 16 KB, 20 chunks/s | 1810 → 1872 ms | 44.7% → 46.3% | 16.7 → 16.7 ms |
| Rich 16 KB, 50 chunks/s | 4045 → 2040 ms | 99.3% → 50.6% | 50.0 → 16.8 ms |
| Rich 16 KB, 100 chunks/s | 7650 → 2211 ms | 99.7% → 54.7% | 116.8 → 16.7 ms |
| Background rich stream, 100 chunks/s | 59 → 78 ms | 1.5% → 1.9% | 16.7 → 16.7 ms |

- Renderer work fell approximately 50% at 50 chunks/s and 71% in the faster case. The latter previously needed 7.67 s to drain four seconds of output; after it took 4.04 s. Wire traffic remains per-chunk: this is render throttling, not transport coalescing.
- At 20 chunks/s there is little batching opportunity, and rich content remains expensive. Small plain/background differences are not evidence of meaningful improvement or regression in this exploratory sample.
- No real-provider chunk sampling, mobile/thermal/power measurement, typing latency, large-catalogue workload or CI performance budget. Browser load was not otherwise controlled; these are indicative results, not guaranteed percentages.

## Reproduce

- Run the Pi `build` suite first; coverage-instrumented assets distort timings.
- At workspace root: `node scripts/measure-streaming.mjs --output=/tmp/streaming.json`.
- Use `--assets=<production-assets-directory>` to compare another build and `--repetitions=3` to select repetitions. Compare recorded asset fingerprints, actual chunk counts and wall times.
- The diagnostic uses temporary fixtures only, makes no model requests, captures no screenshots and closes its browser/server. It does not alter production runtime or provider configuration.
