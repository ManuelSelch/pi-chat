# Activity: Context size

- **Revision:** 3, Context distribution plus average trend; approved.
- **Goal:** Understand typical session sizes, identify outliers, and compare recorded cost across context sizes without implying that size measures quality.
- **Layout:** Add **Context** alongside the three existing Activity reports. Reuse date and project/session scope; open the prototype on Context for review. Charts fit expanded and split panels.
- **Project/all scopes:** A histogram counts each sampled session once by its largest recorded model input in range. Show median and p90 of these per-session peaks. Select a band to see its session count and median recorded cost; select it again to clear.
- **All projects:** Stack each band by project. Give the five projects with the most sampled sessions across the selected range distinct colors and combine the rest into gray **Other**. The ranking and legend stay fixed when selecting a band. A single-project scope uses one color and hides the legend.
- **Trend:** In project/all scopes, group each session by when its largest input in the selected range was recorded, then plot the arithmetic mean of those session peaks per period. Today is hourly, 7d/30d daily, and All uses sample months. Empty periods are gaps. Hover or focus to see the mean and sample count. Selecting a histogram band does not filter the trend.
- **Current session:** Show recorded inputs by model call, with peak, latest input and recorded cost. Focus or hover a point for its value. A drop in size need not be evidence of a particular compaction event.
- **Data proposal:** Count recorded prompt input, including cache-read and cache-write tokens as reported by Pi, rather than total session usage. Missing samples are unknown, not zero. Cost is a separate recorded measure, not a prediction or quality score; consider comparable tasks/models and rework when judging outcomes.
- **Review:** Populated and no-samples states, expanded and split. Everything is simulated; filters and refresh do not read real session data.
- **Approval:** Revision 2 (histogram and top-five project colors) explicitly approved by the user. Revision 3 (histogram plus average trend) explicitly approved by the user for implementation.
