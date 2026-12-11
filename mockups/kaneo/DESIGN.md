# Kaneo task panel

- **Goal:** Browse the correct Kaneo project beside each Pi Chat session.
- **Revision:** 7, compact variant, approved.
- **Agreed:** Repository-wide mapping inherited by worktrees; compact Todo, In progress, In review and Backlog groups. Backlog starts collapsed.
- **Layout:** Tasks is a tab beside Changes and Files in the shared side panel, not a separate Kaneo panel. No expand action. Narrow workspace replaces the conversation with the selected panel; sessions remain selectable and can be hidden.
- **Interactions:** Switch between main/worktree sessions and another repository; switch Changes/Files/Tasks tabs; expand groups; search titles/IDs; inspect details and comments; edit repository mapping; close/reopen shared panel; refresh/retry.
- **Parallel sessions:** Existing fake associations remain visible in session rows only; task-list and detail views have no This session badge or linked-task highlighting; two fake sessions show Working concurrently. No task information or shortcut in the header, and no link/unlink action in task details. Actual agent-to-task context synchronization remains deferred.
- **Feedback applied:** Remove expansion; reuse shared panel tabs; remove the session task header control and Work on this task/Unlink button for now. Remove project identity block entirely; mapping remains available through the gear icon. Remove This session badges, linked-task highlighting and the repository-mapping footer.
- **Mapping:** Changing a repository mapping affects all its sessions and clears that repository's task links in this prototype. This is a proposed consequential behavior requiring scenario review before implementation.
- **States:** Populated, unmapped, empty, loading and error via shared toolbar. Loading is deliberately held until its simulated completion action; retry/refresh restores populated fake data.
- **Fake/omitted:** Deterministic local data only; no Kaneo calls, credentials, agent execution/context injection, editing, durable storage or real Git detection. Workspace selection is read-only. Chat is context, not an interactive composer.
- **State lifetime:** Toolbar state/page changes reload the iframe and reset interactions; session switching preserves local mappings/links for this page lifetime.
- **Annotations:** Agentation is mounted once in the feature; shared preview places it bottom-left. Include Kaneo/compact/state/revision 7 with copied annotation batches.
- **Verification:** HTTP/module serving checks only; browser rendering and interactions remain for user review. Production pipeline not required for isolated mockups.
- **Approval:** User explicitly approved revision 6 (Kaneo page, compact variant) with “approved”; revision 7 removes the mapping dialog's repository/worktree explanation and renames Save mapping to Save, as explicitly requested afterward. User then explicitly approved revision 7 with “approved. continue”. Design and repository-wide mapping behavior are unchanged. Approved source is preserved. Executable scenario approval is required before production implementation.
