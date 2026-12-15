# Follow-up review

- Revision 1, `side-panel` approved: “thats a good first version. implement it as a plugin”. Keep the chat beside the review queue on wide screens; use the full content area on narrow screens.
- Review starts with a draft, not a session or score. Select a row; skim expected behavior, observed behavior, what verification missed, and the smallest useful prevention. Inline references open the relevant excerpts. Inferences are labeled.
- Mark Gap, New request, or Unclear without opening the whole session. Selecting another item does not send anything. For this mock, marks live only in React state.
- Scan starts from the current worktree without choosing individual cases. One consent dialog previews Jev and LLM destinations and scope. The LLM stage shows a maximum of five and explains that Jev rank determines which cases proceed. Cancel sends nothing.
- Fake states: drafts ready, approval, no follow-ups, explanation error. All excerpts, provider calls, source navigation, and re-scan results are simulated. No live uploads, session reads, issue edits, or fixes.
- Approval covers the layout, explanation-first review, and one batch-consent interaction. Existing CLI and Pi Chat journeys are unchanged.
