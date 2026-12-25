# Shared worktree launcher

- Revision 3 (`worktree-launcher`, shared variant) approved. User: “approved. implement” after confirming the new-worktree and task Start work flows.
- **Home:** Icon-only plus opens the launcher without an open session. The last-used repo and default base are visible and can be changed. Enter creates a fresh session in the new checkout.
- **Quick Open:** New worktree is a searchable action in All or / Actions. It opens the same launcher; Back, Cancel, or Escape returns to the previous search.
- **Large lists:** Repository and base branch open search views inside the same launcher, not dropdowns. Show recent repos and group the rest by project area; group branches by default, local, and remote. Results scroll independently and support arrow keys and Enter. Returning preserves the branch draft; changing repository resets only the base to the new repo’s default.
- **Kaneo:** Start work uses the mapped repo and suggests a branch from the task ID and title. Create links the task to the mock worktree and opens a fresh chat with an editable, unsent draft. The task status does not change. Returning to the task offers Open worktree, preserving the draft; Copy suggested branch remains available.
- **Review:** Use the shared toolbar to start on Home, Quick Open, a Kaneo task, or an already linked task. Selection changes reload the iframe and reset local interactions.
- **Limits:** Fake repositories, task data, branch collisions, and worktrees. No API, Git changes, session execution, or persistence. Only the touched paths are interactive; surrounding session chrome is illustrative.
