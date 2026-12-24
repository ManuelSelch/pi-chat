# New worktree panel

- Revision 2, **in review**. The earlier session-navigation mockups remain available for reference.
- **Unified launcher:** ⌘K and ⌘O open the same search for sessions, actions, and Pi commands. A leading slash narrows the search to Pi commands; choosing one inserts it in the composer for argument completion rather than running it.
- **Separate shortcuts:** ⌘K opens commands at the composer; ⌘O opens sessions and app actions. Both can find **New worktree** in this comparison. The panel after selection is identical.
- Use **Start in a session** to compare shortcuts. `/review` and its branch suggestions, session search, and Settings are stand-ins; the mockup executes no extension commands. Escape from the composer’s command mode restores the existing draft.
- Compact create popover from an existing session: one branch field, one Create action, and a non-interactive “Starts from main” line. No base selector or repeated source branch.
- Keyboard: open **New worktree** in the command palette, type the branch in the focused field, and press Enter. Escape returns to the composer. Create opens a fresh session; the original checkout, conversation, and draft remain intact.
- States: panel open, start in a session, and no local `main` (Create disabled; no fallback). The missing-main state assumes a literal local `main` for this draft. Confirm the policy for repositories that use another branch before implementation.
- Create only: `/new`, Move conversation, and agent-managed Git workflows remain outside scope. All behavior is simulated; no Git commands or production changes.
