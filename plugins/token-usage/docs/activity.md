# Activity reports

- **Activity** is a second side-panel contribution of the Token Usage plugin; **Usage** remains unchanged.
- Choose **Tools** (calls/failures grouped by tool/project) or **Messages** (human messages, assistant messages, tool calls). All projects and **7d** are the defaults.
- Filter by current session or repository project; linked worktrees share a project. The names-only picker searches project names, keeps All projects/Current session pinned, and limits project scrolling to 280px. Duplicate names remain separate project identities; folder paths are not shown or searched. Today is hourly, 7d/30d are daily, and All adapts to history length using the Usage calendar buckets.
- Refresh explicitly to read newly persisted activity, including sessions recorded outside Chat. Reports do not poll or promise in-memory-only telemetry. Failures are retryable without changing filters.
- Human/assistant counts are recorded user/assistant-role messages, including tool-only and usage-free assistant messages. Stream deltas, tool results, custom messages, compaction metadata and usage sidecars are excluded.
- Tool requests count once, including pending invocations. Matching results supply failure flags, not another call. Orphan results count once. Pending is not a recorded failure; failure rate is failures divided by all recorded invocations.
- Current session includes its own recorded history, not siblings or child sessions. Project/all scopes include persisted subagents and deduplicate copied fork entry/tool-call identities after scope filtering.
- Smooth stacked areas pass through recorded bucket values. Hover or keyboard-focus a bucket to inspect the shared breakdown; leaving restores totals. Chart/breakdown share up to five groups, folding a larger tail into Other.
- Agent/tool duration collection is not implemented in this slice.

## Ownership

- The plugin host owns local scanning/cache, repository resolution and the content-free `token-usage.activity` RPC. Transcript text never appears in report responses.
- Activity's pure domain owns aggregation/view preparation. Its browser container/hook owns request cancellation, filter selection and manual refresh; components own presentation and bucket inspection.
- Current-session history is resolved through the SDK's saved-session path, not by treating a public runtime-incarnation ID as a persisted session ID. No active session disables that scope.
- Acceptance: [recorded-data scenarios](../src/host/__tests__/activity.scenarios.test.ts), [panel scenarios](../src/web/components/__tests__/activity.scenarios.dom.test.tsx). DOM fixtures verify presentation, not full-shell navigation.
