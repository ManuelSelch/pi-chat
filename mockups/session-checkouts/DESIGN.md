# Sessions and worktrees

- Revision 1, **in review**. No approved variant yet.
- Keep the Pi Chat shell, Home search, and project sidebar. Conversation titles come first everywhere; branches are checkout context. Later and Archive remain reachable.
- Compare three ways to start: **Composer picker** selects the checkout in a draft composer; **Setup dialog** and **Setup panel** select it before opening a fresh composer.
- All variants share the same header split: checkout chip for Git operations, session menu for conversation actions. The primary checkout can be on a branch other than `main`.
- Toolbar states: **Home**, **Shared worktree** (two titled sessions on one branch), **Move conversation** (prefilled base and a retained draft), and **Missing checkout** (read-only until an explicit destination is selected).
- Move simulates changing the execution checkout without copying source edits. Missing checkout recovery requires an explicit choice; it never falls back to primary.
- Narrow layouts make the session sidebar an overlay. Changing the review toolbar selection resets local interactions.
- Fake state only. Starting, moving, pushing, merging, and removing do not execute commands. Git failure and cleanup flows, product integrations, and persistence are outside this review. Their omission does not approve any behavior removal.
