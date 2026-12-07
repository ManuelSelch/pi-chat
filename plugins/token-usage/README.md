# Token usage plugin
- Independent workspace: `@manuelselch/pi-plugin-token-usage`; no Chat or Server imports.
- Conditional root exports load host or web declarations. Explicit `/host` and `/web` exports are also available.
- Web entry contributes the **Usage** tab at the generic `side-panel` placement. Its provider owns no per-project state; the panel fetches one snapshot and slices it locally.
- Host entry provides the `snapshot` RPC method through contract version 1. It scans local Pi sessions with the vendored pi-stats scanner ([NOTICE](src/vendor/pi-stats/NOTICE.md)) and returns per-range, per-dimension series. Chat explicitly registers both environments and allowlists the contract.
- Ranges: **Today** (hourly, 24 buckets, one merged stacked-bar chart), **7d**, **30d** and **All** (daily small multiples; weekly or monthly buckets once the history is long). The metric toggles tokens/cost and the dimension toggles model/provider/project.
- The grid shows at most 5 charts (top 4 + `Other`); the share list shows the top 8 + `Other`. `seriesTotal` keeps each `Other (n)` count honest even when a workspace has dozens of projects.
- The scanner reuses pi-stats' file cache, fork/sidecar de-duplication and persisted subagents. Provider-aware records use `<agent dir>/pi-token-usage/cache.json`, separate from the TUI extension's cache.
- Reading is entirely local; no network or billing API. Costs are the estimates Pi already recorded, not an invoice.
- No per-session drill-down, live provider-limit queries, pricing lookup or persistence.
