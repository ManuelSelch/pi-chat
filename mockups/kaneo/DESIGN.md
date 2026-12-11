# Kaneo task panel

- **Goal:** Browse the correct Kaneo project beside each Pi Chat session.
- **Revision:** 2, compact variant, in review. No approval yet.
- **Agreed:** Repository-wide mapping inherited by worktrees; compact Todo, In progress, In review and Backlog groups. Backlog starts collapsed.
- **Layout:** Tasks is a tab beside Changes and Files in the shared side panel, not a separate Kaneo panel. No expand action. Narrow workspace replaces the conversation with the selected panel; sessions remain selectable and can be hidden.
- **Interactions:** Switch between main/worktree sessions and another repository; switch Changes/Files/Tasks tabs; expand groups; search titles/IDs; inspect details and comments; explicitly link/unlink a task; open linked task from header; edit repository mapping; close/reopen shared panel; refresh/retry.
- **Parallel sessions:** Header explicitly labels the viewed session's linked task as “Session task”; there is no globally active task. Each session row shows its own task ID or No task; two fake sessions show Working concurrently. Links do not automatically track agent activity or Kaneo status. The header shortcut opens Tasks even from Files/Changes.
- **Feedback applied:** Remove expansion; reuse shared panel tabs; clarify session-scoped task identity for parallel work. Actual agent-to-task context synchronization remains a production design question, not implemented behavior.
- **Mapping:** Changing a repository mapping affects all its sessions and clears that repository's task links in this prototype. This is a proposed consequential behavior requiring scenario review before implementation.
- **States:** Populated, unmapped, empty, loading and error via shared toolbar. Loading is deliberately held until its simulated completion action; retry/refresh restores populated fake data.
- **Fake/omitted:** Deterministic local data only; no Kaneo calls, credentials, agent execution/context injection, editing, durable storage or real Git detection. Workspace selection is read-only. Chat is context, not an interactive composer.
- **State lifetime:** Toolbar state/page changes reload the iframe and reset interactions; session switching preserves local mappings/links for this page lifetime.
- **Annotations:** Agentation is mounted once in the feature; shared preview places it bottom-left. Include Kaneo/compact/state/revision 2 with copied annotation batches.
- **Verification:** HTTP/module serving checks only; browser rendering and interactions remain for user review. Production pipeline not required for isolated mockups.
- **Approval:** Pending explicit user review; no production implementation authorized.
