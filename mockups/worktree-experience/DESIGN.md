# Feature workspaces

- Revision: 1. Review status: superseded; user clarified that lifecycle actions, not session organization, are the goal. No approval received.
- Replacement: [worktree lifecycle mockups](../worktree-lifecycle/DESIGN.md).
- Goal: make one worktree per feature explicit, with multiple conversations sharing its branch and files.
- Scope: isolated dark-theme React mockups; no production changes.

## Concepts

- [01 Switcher](./?concept=minimal): preserve the flat session Inbox; switch features from the branch menu.
- [02 Feature sidebar](./?concept=sidebar): repository → feature → sessions, with an explicit new-session action inside the selected feature.
- [03 Feature overview](./?concept=overview): add a feature landing page showing its sessions and workspace facts; open a session to chat.
- All concepts support feature switching, sidebar toggling, a new-feature dialog, additional sessions, and simulated messages. Header plus creates a session in the current feature; sidebar plus creates a feature.

## States and interactions

- `?concept=sidebar&state=create`: new-feature dialog open.
- `?concept=sidebar&state=shared`: shared-writer warning; simulated send requires explicit shared-editing consent.
- New sessions in a feature with an active simulated agent also show the shared-writer warning.
- New features select their first session; new sessions stay in their feature and receive a title on simulated send.
- Feature overview lists setup as ready and shows a fake changed-file count.
- Narrow layouts use an overlay sidebar, toggled with the header control. Wide layouts keep it docked.
- Existing main-checkout, archive, Later, merge, cleanup, setup/retry, and search journeys are not implemented or removed by these mockups; production scope requires separate scenario review.

## Assumptions and limitations

- Feature name is distinct from its branch; named branches, not detached HEAD.
- All state is deterministic fake data held in React memory and resets on reload.
- Dialog creation is immediate local simulation, not real Git or first-send provisioning; base/setup fields are illustrative only.
- No backend, persistence, real filesystem/editor access, setup execution, concurrent-writer enforcement, or Git operations.
- Shared-editing consent illustrates a deliberate choice, not a complete concurrency policy.
- HTTP/module serving checks do not prove browser rendering or interactions. Browser automation and screenshots are not requested.
- Agentation uses its local annotation/copy workflow only; no external endpoint.

## Review

- Choose a navigation direction, then review new-feature versus new-session placement and the shared-worktree warning.
- Copy Agentation comments as one Markdown batch and paste into the conversation.
- Mockup approval is visual/interaction approval only; production behavior still needs executable scenario approval.
