# Vendored: @hank-warren/pi-stats

These files are copied from [`@hank-warren/pi-stats`](https://github.com/hank-warren/pi-extensions/tree/main/packages/pi-stats) v0.5.0 (MIT, see `LICENSE`) so the plugin reuses its proven session scanning, cache, fork/sidecar de-duplication and usage parsing.

Local modifications:

- Module specifiers rewritten from `.ts` to `.js` for this repository's compiled build.
- `UsageRecord.provider?: string` added and populated from the assistant/tool message, `usage` entry or sidecar record, so the panel can group by provider. The TUI extension does not need this field.
- `statsCachePath()` writes to `<agentDir>/pi-token-usage/cache.json` instead of the TUI's `<agentDir>/pi-stats/cache.json`, so provider-aware records are not dropped when the TUI rebuilds its own cache.

- Cache version 5 adds content-free recorded user/assistant message identities and tool-invocation records for Activity reports, independently of model usage. Invocation requests and results are paired without double-counting; pending requests are retained. Earlier cache versions are rebuilt.
- ActivityMessageRecord.durationMs and ToolCallRecord.durationMs were added and populated from the durationMs Pi persists on assistant messages and tool results, so Activity can report model and execution time. Invalid values normalize to absent rather than zero, which leaves unsupported upstream callers unchanged.
- Cache version 6 rebuilds caches written before those duration fields existed.
- Cache version 7 preserves measured prompt tokens and known cost on assistant Activity records; older caches are rebuilt from local transcripts.

Reconcile these local changes when re-syncing from upstream pi-stats.
