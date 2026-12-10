# Journey performance baseline

- Pre-optimization baseline; see the [title-cache follow-up](title-cache.md), [incremental session-listing follow-up](session-index.md) and [streaming draft measurements](streaming.md) for implemented slices and new measurements.
- Diagnostic at source revision `002751320923ce816e98303252e003dfb7220511`; no production changes.
- Evidence: [raw samples and protocol timelines](baseline.json), including measurement-script SHA-256 and environment.
- Environment: Apple M2 Max, macOS arm64, Node 26.14.0, headless Chromium, uninstrumented production assets. Other local applications were not stopped; filesystem caches were not flushed.

## Results

- Medians below; five small-fixture runs, three real-history runs. These are exploratory measurements, not reliable p95 budgets.
- Real-history browser runs merge read-only local history into the existing isolated browser driver. All session creation, archive writes and Git worktrees remain in temporary fixtures. Real archive metadata is not applied in these browser runs, so more history may be visible than in the normal app.
- Local history: 1,602 sessions, 1.09 GB of transcripts, 417 catalogue projects; browser fixtures add temporary projects.

| Journey | Small fixture | Real-history scale |
| --- | ---: | ---: |
| Navigation → home search exists | 97 ms | 105 ms |
| Navigation → full catalogue observed | Not sampled separately | ≤10.59 s |
| Create session → driver ready | 68 ms | 2.74 s |
| Open quick switcher | 30 ms | 263 ms |
| Archive attempt → home | 79 ms | 15.71 s |
| Worktree command → sidebar label | 79 ms | 3.68 s |
| Then open switcher → worktree visible | 36 ms | 356 ms |

- Catalogue-ready time is an upper bound observed after polling for the first full catalogue event, not an exact paint timestamp. Protocol events arrived at 9.57–10.68 s from driver start.
- Action timings include Playwright actionability waits/assertion polling. Worktree numbers include filling/submitting the command, real Git in a tiny fixture repository, session switching and UI updates; they do not measure the installed worktree extension or a large checkout.
- Typing: 80 input observations per sample; next-frame p95 roughly 14–16 ms, maximum 19 ms. The 20-rich-turn fixture also stayed responsive (one sample). These are input-event → animation-frame opportunities, not physical-key → painted-pixel latency or INP.
- At real-history scale the session UI had 34,587 DOM elements. Each run recorded 36–37 browser tasks over 50 ms; worst stalls were 1,001–1,012 ms. No such long tasks occurred in the small-fixture runs. Typing samples did not coincide with these stalls, so intermittent typing lag remains unconfirmed.

## Findings and next targets

- **Full catalogue discovery dominates startup.** Direct service scans took 8.36–8.76 s. Session listing consumed 3.26–3.33 s; an independently repeated session-name provenance pass consumed 3.35–3.36 s; 355 sequential directory discovery calls consumed 1.68–1.94 s per scan. The name-pass probe is additional diagnostic work, not extra time to add on top of the full-scan result.
  - At the baseline revision, catalogue scanning reread every session for listing and title provenance, then discovered repositories sequentially.
  - Implemented: one fingerprint-validated [session index](session-index.md) now serves both listing and titles, so warm scans read no transcripts and cold scans read each once. The remaining warm cost is Git discovery (~1.8 s).
  - Next optimization candidate: cache/deduplicate repository discovery with bounded concurrency.
- **Apparent archive slowness is not primarily the archive write.** The protocol timeline shows the preceding scripted prompt taking 14.17–14.47 s to finish. Only afterwards did the UI send `session.archive`; its response took 32–35 ms.
  - [Prompt completion](../../packages/pi-server/src/transport/command-handler.ts#L20) awaits a full catalogue refresh before `operation.finished`. The browser's archive action waits for the session to become idle. Consider separating essential operation completion from background global reconciliation, while preserving inventory consistency and existing safety rules.
- **Catalogue-scale rendering introduces substantial UI stalls.** Session creation, archive transitions and worktree-label changes become slow even though the fixture repository is tiny. The [sidebar](../../packages/pi-chat/src/web/features/sessions/inbox/components/InboxView.tsx#L56) maps all expanded rows; the large DOM and long tasks justify a browser CPU profile before choosing virtualization, memoization or narrower subscriptions. DOM count alone does not establish which React component is responsible.
- **Cached metadata-only work is already inexpensive:** 7.8 ms median at the service boundary. Preserve that fast path rather than making archive/removal rescan history.
- Still missing: actual installed-extension startup/worktree timings, typing during streaming/catalogue publication, large-repository Git checkout, plugin-by-plugin attribution, memory growth, stable regression budgets and CI integration.

## Reproduce

- Run the Pi `build` suite first; do not use coverage-instrumented assets for timings.
- From `packages/pi-chat`, run `npx tsx ../../scripts/measure-journeys.ts --output=../../docs/performance/new-run.json` for isolated journeys.
- The benchmark lives in workspace `scripts/`, not Chat: cross-package diagnostic access to Server internals must not bypass Chat's public-export boundary.
- Direct catalogue diagnostics now copy archive/removal metadata and write derived session-index entries only to a temporary directory. The first run is cold; later runs recreate the service over the warmed index. Browser fixture metadata/index directories remain fresh for each run.
- Add `--local-catalogue --real-scale` for read-only local-history profiling plus browser journeys at that history size. These modes can take several minutes and display real history in the diagnostic browser; output omits history titles, content and paths.
- `--local-catalogue-only` runs the local catalogue scan without a browser. `--real-scale-only` omits small-fixture browser journeys. Both require existing readable local history for meaningful scale results.
- Compare individual samples and protocol timelines, not only summaries. Input-to-frame summary rows aggregate per-run medians; per-input p95/max live in each sample's details.
- Chromium must be installed for the workspace's Playwright version. No model requests, browser screenshots or persistent preview servers are used.
