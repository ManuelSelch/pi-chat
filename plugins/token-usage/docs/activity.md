# Activity reports

- **Activity** is a second side-panel contribution of the Token Usage plugin; **Usage** remains unchanged.
- Choose **Tools** (calls and failure rates grouped by project by default, or by tool), **Duration** (recorded model versus tool execution time), or **Messages** (human messages, assistant messages, tool calls). All projects and **7d** are the defaults.
- Filter by current session or repository project; linked worktrees share a project. The names-only picker searches project names, keeps All projects/Current session pinned, and limits project scrolling to 280px. Duplicate names remain separate project identities; folder paths are not shown or searched. Today is hourly, 7d/30d are daily, and All adapts to history length using the Usage calendar buckets.
- Refresh explicitly to read newly persisted activity, including sessions recorded outside Chat. Reports do not poll or promise in-memory-only telemetry. Failures are retryable without changing filters.
- Human/assistant counts are recorded user/assistant-role messages, including tool-only and usage-free assistant messages. Stream deltas, tool results, custom messages, compaction metadata and usage sidecars are excluded.
- Tool requests count once, including pending invocations. Matching results supply failure flags, not another call. Orphan results count once. Pending is not a recorded failure; failure rate is failures divided by all recorded invocations.
- Current session includes its own recorded history, not siblings or child sessions. Project/all scopes include persisted subagents and deduplicate copied fork entry/tool-call identities after scope filtering.
- Calls use smooth stacked areas. Failure rates use separate smooth lines because percentages cannot be added. Buckets without calls show gaps. Hover or keyboard-focus a bucket to inspect its breakdown; leaving restores range totals.
- The failure-rate breakdown shows failures / calls alongside each percentage. Range rates divide summed failures by summed calls, rather than averaging bucket percentages.
- Project failure rates chart up to five projects by call volume, without an Other line. The breakdown lists every project with calls in the range by failure rate; matching swatches identify the plotted projects, each with a distinct color assigned by chart order. Use the project filter to chart any one project.
- Calls and tool-grouped failure rates keep the busiest four and fold the rest into Other when more than five groups are present. The tool-grouped Other rate uses summed failures and calls.
- Duration summarizes durations Pi already persists in the transcript: each assistant response contributes its model-response time, and each tool result contributes its execution time. Counts and durations come from one scan; no timer, sidecar or in-memory telemetry is added.
- Recorded durations are disjoint: model time excludes tool execution, and tool time accumulates real work, so parallel calls can overlap and are not wall-clock elapsed time. Durations nested inside another tool, such as a codemode script's own tool calls, are already part of that tool's duration and are not added again.
- Missing or invalid durations stay unknown instead of becoming zero or a timestamp-gap estimate. Pending calls and legacy records without durations are therefore untimed. Duration totals show **—** with "Timing not recorded" when nothing in scope is timed. Partial timing shows known totals without a coverage notice. Counts stay available in the other reports.
- Duration totals occupy two equal-width columns with centered values and labels. Values use milliseconds, seconds, or minutes below one hour, then hours and whole remaining minutes (for example **1h 15m**).
- The Duration chart draws the two series as independent lines rather than stacked areas, because adding model and tool time would describe a total that no wall clock measured.
- Contract revision 2 adds the per-bucket durations block (agent and tool milliseconds plus missing counts); revision 1 reported counts only. There is no legacy fallback, and counts keep their revision 1 meaning.

## Ownership

- The plugin host owns local scanning/cache, repository resolution and the content-free `token-usage.activity` RPC. Transcript text never appears in report responses.
- Activity's pure domain owns aggregation/view preparation. Its browser container/hook owns request cancellation, filter selection and manual refresh; components own presentation and bucket inspection.
- Current-session history is resolved through the SDK's saved-session path, not by treating a public runtime-incarnation ID as a persisted session ID. No active session disables that scope.
- Acceptance: [recorded-data scenarios](../src/host/__tests__/activity.scenarios.test.ts), [duration scenarios](../src/host/__tests__/activity-duration.scenarios.test.ts), [panel scenarios](../src/web/components/__tests__/activity.scenarios.dom.test.tsx), [duration panel scenarios](../src/web/components/__tests__/activity-duration.scenarios.dom.test.tsx). DOM fixtures verify presentation, not full-shell navigation.
