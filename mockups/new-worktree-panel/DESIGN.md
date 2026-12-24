# New worktree panel and launcher

- Revision 6, **in review**. Use **Start in a session** to compare shortcuts or **Panel open** to compare creation directly. Changing toolbar selections resets the demo.
- Both Quick Open variants preserve **All / Folders / Worktrees / Sessions / Actions**. Worktrees are checkout results; worktree operations are Actions. Results always display plain-language titles, even for slash searches. Typing `/worktree` suggests **New worktree**; Tab still inserts the slash command into the input.
- **Unified:** ⌘K opens the launcher with `/` already entered and slash actions visible. ⌘O opens the same launcher with an empty query and all categories. After ⌘K, type `work`; after ⌘O, search for **New worktree**. Tab inserts `/worktree `; type a new branch and press Enter. Creation runs from local `main` and opens a fresh session. The source checkout, conversation, and draft stay intact. No second popup or base selector.
- `/review` demonstrates a Pi command with existing branch suggestions. Tab fills a command or highlighted argument; Enter submits. The launcher stays open for missing or invalid values. Escape from the argument step returns to search.
- Move takes a new branch argument. Push, merge, and remove show a confirmation in the same launcher; this mockup does not define or change their Git safety rules. `/new` typed in the composer still starts a fresh session here.
- **Separate:** ⌘K opens composer completions; ⌘O opens Quick Open. New worktree uses the compact branch-only popover for comparison.
- The missing-main fixture blocks creation without choosing a different base. Branches, folders, history, commands, and operations are simulated. No production changes or real Git operations.
