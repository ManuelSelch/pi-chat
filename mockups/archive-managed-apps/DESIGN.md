# Archive and stop Managed Apps

- Revision 2 (composer variation): explicitly approved (“approved”). Keep one **Archive Session** action in the shared session actions (composer and command palette).
- When the browser plugin reports an active Managed App and no other live session in the worktree, Archive opens a dialog with an unchecked **Also stop Managed Apps in this worktree** checkbox. Otherwise Archive behaves as before.
- If checked, archive first and then stop the worktree’s Managed Apps. If unchecked or canceled, no apps stop. Close Session and other worktrees are unaffected.
- Pi Chat owns Archive Session and exposes a generic way for plugins to contribute an option to it. The browser plugin owns Managed App eligibility and cleanup.
- Production must recheck the sibling condition on the server. If another session makes the command ineligible, leave archive and app state untouched. If archiving fails, do not stop apps; if cleanup fails after archive, report it without implying the archive was undone.
- Fake sessions, archive outcome and process status; no backend calls. The sidebar status stays visible in the prototype for review, not as a change to navigation.
