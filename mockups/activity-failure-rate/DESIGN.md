# Tool call failure rate

- Revision 3, **approved**. Page: Activity failure rate; variant: Tools.
- Tools opens grouped by **Project**; **Calls** remains the initial metric, and the Tool grouping is still selectable.
- Replace **Failures** with **Failure rate** for both groupings. Plot independent smooth percentage lines through the recorded bucket values without overshoot; no calls means a gap, not 0%.
- Breakdown shows rates and compact counts (`12 / 89` for 12 failures in 89 calls) for the whole range or focused bucket. Whole-range rates use summed failures and calls, not averages of bucket percentages.
- Sample data only; the range and scope labels are illustrative. No live refresh, scope switching or other report previews.
- Approval: user explicitly approved revision 3 and requested implementation.
