# Activity duration

- Revision: 2. Status: approved.
- Goal: compare recorded model-response time against tool execution time using existing saved message.durationMs fields.
- Add Duration alongside existing Tools and Messages; preserve filters, manual refresh, and count reports.
- Agent (model) excludes tool execution and user idle time. Tool totals sum execution durations; parallel calls can overlap and are not wall-clock elapsed time.
- Show duration totals, two time series, and a shared bucket/total breakdown. Hover or keyboard-focus buckets to inspect values.
- Responsive expanded and split-panel layouts reuse the existing Activity mockup.
- Fake data only; no timing collection or production changes. Scope and refresh interactions are simulated.
- `?state=unknown`: historical timing unavailable. Also supports `?state=empty`, `?state=loading`, `?state=error`, and `?panel=split`.
- Reuse persisted assistant and tool-result durationMs; do not install a separate collector or infer durations from timestamp gaps. Missing fields are unknown. Sum top-level tool results only; nested calls are included in parent durations. Executable scenarios will define mixed coverage, cancellation and incomplete records before implementation.
- Approval: user explicitly approved revision 2 in chat. Covers UI intent; executable scenario approval remains required.
