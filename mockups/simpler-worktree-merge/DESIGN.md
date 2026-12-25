# Simpler worktree merge

- Revision 1 (compact), explicitly approved for implementation in chat.
- Keep the existing merge confirmation shell, with the branch route and Merge button on one row where space allows. Drop counts, the remove-after-merge checkbox, and the archive/Home notice.
- Focus Merge when ready so Enter submits; keep mouse and dismissal controls. Preserve blockers and failure feedback.
- Scope: no automatic worktree removal from this popup. The separate explicit Remove worktree action is unchanged. Successful merges keep the existing session/archive and Home behavior.
- All actions are simulated. The toolbar can show ready, blocked, and error states.
