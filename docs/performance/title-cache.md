# Incremental catalogue title cache

- Superseded by the [combined session index](session-index.md), which folds listing and title/provenance into one fingerprint-validated read. This page records the earlier title-only slice.
- Implemented scope: reuse durable session titles/provenance across full refreshes and server restarts; preserve external rename/clear, file replacement, deletion, archive metadata and failure recovery.
- Implementation: [SessionIndex](../../packages/pi-server/src/projects/session-index.ts); [approved executable scenarios](../../packages/pi-server/test/modules/server/projects/session-index.test.ts).
- Evidence: [before](baseline.json), [after](title-cache.json). The after-run records base Git revision, dirty source paths, compiled implementation hashes and the measurement-script hash.

## Measurements

- Same Apple M2 Max/Node 26 environment, without coverage instrumentation. History grew from 1,602 to 1,607 sessions. Samples are exploratory and the host was evidently loaded during parts of the after-run, so timing deltas are indicative, not controlled.

| Boundary | Before | After |
| --- | ---: | ---: |
| Full catalogue, index reused after service recreation | 8.36–8.76 s, always rereading titles | 6.27–6.89 s, zero title rereads |
| Full catalogue, same service with warmed index | No separate sample | 7.24–8.60 s |
| Full catalogue, empty index (cold) | n/a (no index) | 19.72 s, one sample |
| Independent uncached title probe (host-load reference) | 3.27–3.36 s | 4.47–8.07 s |
| SDK session listing (host-load reference) | 3.26–3.33 s | 3.58–7.40 s |
| Metadata-only refresh | 7.78–7.82 ms | 7.21–8.35 ms |
| Real-history fixture: archive attempt → home | 15.49–16.32 s | 9.84–18.56 s |
| `session.archive` request alone | 32–35 ms | 28–36 ms |
| Real-history browser: catalogue first observed | 9.76–11.57 s | 10.77–30.74 s |

- **Mechanism evidence is deterministic; timing evidence is not.** Scenarios assert exact provenance-body read counts: zero reads for unchanged files, one read when a single file changes, zero after restarting the service, and correct values after rename/clear/replacement/recreation. The 8.36 → 6.27 s best-observed warm scan is consistent with skipping that work, but the after-run's independent title probe and SDK listing were also 1.4–2.2× slower than the baseline's, so the timing delta is not a clean measure of the change.
- **No cold-start improvement claim:** the first scan with an empty index took 19.72 s, and real-history catalogue arrival was no faster. The index must still be built once.
- **Archive/prompt improvements are not established.** The archive operation itself was already ~30 ms; the surrounding wait varies with prompt completion and catalogue refresh (8.3–17.0 s in the after-run). One after-run sample was worse than every baseline sample.
- Session creation (~2.65–3.34 s), worktree command-to-sidebar (~2.81–3.36 s) and roughly one-second browser stalls are unchanged. Steady typing stayed responsive; catalogue-update/streaming typing lag is not addressed here.

## Current behavior and limitations

- The title-only slice appended `.session-names.json` to the complete metadata filename; the [combined index](session-index.md) now uses `.session-index.json`. Either way custom metadata names cannot collide; a regression test covers the current case. It is disposable, private-mode derived storage, not another transcript store; see [configuration](../../packages/pi-server/docs/CONFIGURATION.md).
- Fingerprints use device/inode, size and nanosecond mtime/ctime. Missing/corrupt caches rebuild; failed reads are retried; racing file versions are not cached under the wrong fingerprint. Unlisted entries are pruned on full scans. Cache-write failures do not block catalogue loading.
- SDK session listing, Git discovery, prompt completion and sidebar rendering are unchanged; they remain the dominant uncovered costs, including cold start.
- Next candidates, each needing its own reviewed slice and better measurement isolation: incremental session listing for cold start, prompt-completion decoupling, and browser CPU profiling of the ~1 s stalls.
