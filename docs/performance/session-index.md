# Incremental session listing

- Implemented scope: reuse durable session listing records (`id`, `cwd`, `firstMessage`, `modified`, `created`, `messageCount`) and title/provenance across full refreshes and server restarts; preserve external rename/clear, file replacement, deletion, archive metadata and failure recovery.
- The server now owns session discovery and parsing, replacing the SDK `SessionManager.listAll` full read. One fingerprint-validated pass produces both the listing record and the name, so a cold scan reads each transcript once and a warm scan reads only changed transcripts.
- Implementation: [SessionIndex](../../packages/pi-server/src/projects/session-index.ts), [PiSessionStore](../../packages/pi-server/src/projects/pi-session-store.ts), [session-transcript](../../packages/pi-server/src/projects/session-transcript.ts); approved executable [freshness/recovery scenarios](../../packages/pi-server/test/modules/server/projects/session-index.test.ts) and [SDK listing parity](../../packages/pi-server/test/modules/server/projects/session-listing-parity.test.ts).
- Evidence: [after](session-index.json), compared with the earlier [title-only slice](title-cache.md) and the [pre-optimization baseline](baseline.json). The after-run records base Git revision, dirty source paths, compiled implementation hashes, the measurement-script hash and environment.

## Measurements

- Same Apple M2 Max/Node 26 environment, without coverage instrumentation, 1,608 local sessions (~1.10 GB). `--local-catalogue-only` means no browser run. Samples are exploratory; the host was not otherwise controlled.

| Boundary | Title cache only | With incremental listing |
| --- | ---: | ---: |
| Full catalogue, first scan (cold index) | 8.36–8.76 s (baseline) | 5.23 s |
| Full catalogue, index reused after service recreation | 6.27–6.89 s | 1.92–1.93 s |
| Session listing stage, cold | 3.26–3.33 s (SDK) | 3.28 s |
| Session listing stage, warm | 3.26–3.33 s (SDK) | 33–35 ms |
| Git discovery stage | 1.68–1.94 s | 1.81–1.86 s |
| Metadata-only refresh | 7.2–8.4 ms | 6–7 ms |

- **Warm scans no longer reread transcripts.** The session-listing stage drops from ~3.3 s to ~34 ms, so the remaining warm scan is Git discovery. The full warm scan is ~1.92 s versus ~6.6 s after the title-only slice.
- **Cold scans improved too.** Sharing one index between listing and names means a cold scan reads each transcript once instead of twice; the cold full scan fell from ~8.5 s to ~5.2 s. First-run cost is still dominated by reading all history.
- **Mechanism evidence is deterministic; timing evidence is not.** Scenarios assert exact transcript read counts: 3 reads for 3 new sessions, zero on the next refresh, zero after restarting the service, one read when a single file changes, correct values after rename/clear/replacement/deletion/recreation, and zero after index corruption/unwritable recovery. A parity test compares the server parser field-for-field against `SessionManager.listAll`.

## Current behavior and limitations

- Cache filename appends `.session-index.json` to the complete metadata filename, so custom metadata names cannot collide. It is disposable, private-mode derived storage, not another transcript store; see [configuration](../../packages/pi-server/docs/CONFIGURATION.md). The older `.session-names.json` file is obsolete and can be removed.
- Fingerprints use device/inode, size and nanosecond mtime/ctime. Missing/corrupt caches rebuild; failed reads and files changed during a read are not cached; racing file versions are not associated with old bytes; unlisted entries are pruned; cache-write failures do not block catalogue loading. Headerless or invalid transcripts are omitted, matching the SDK.
- The server parser must reproduce SDK listing semantics (`modified` from message activity time, `firstMessage` from the first user text or `"(no messages)"`, `messageCount` from `type:"message"` entries). The parity test guards this; a future SDK change would need the server to follow or the SDK to expose a per-file API.
- Git discovery, prompt completion and sidebar rendering are unchanged; Git (~1.8 s warm) is now the dominant covered cost. Next candidates, each needing its own reviewed slice: repository-discovery caching/deduplication with bounded concurrency, prompt-completion decoupling and browser CPU profiling of the ~1 s stalls.

## Reproduce

- Run the Pi `build:packages` suite first; do not use coverage-instrumented assets for timings.
- From `packages/pi-chat`, run `npx tsx ../../scripts/measure-journeys.ts --local-catalogue-only --output=../../docs/performance/session-index.json`.
- `--local-catalogue-only` reads real history and a temporary copy of metadata, writes the derived session index to a temporary directory and runs no browser. Output omits history titles, content and paths.
- Compare individual samples, not only summaries. Three samples are exploratory; p95 is effectively the maximum.
