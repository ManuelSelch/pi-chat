# Pi Chat preview tabs
- Revision 3 (`top-level`): approved. Goal: use top-level side-panel tabs as preview widgets, without a separate chat widget or Browser tab.
- The agent can open a named preview directly. Switching tabs preserves its content; closing a tab with × hides it without stopping the preview. The + menu lists available previews not currently shown and retains manual URL opening.
- Stop preview (in the selected tab’s actions) removes the preview from the available list and closes its tab. The selected tab falls back to its neighbor or the empty panel. A manually added URL is not a managed process and shows Remove preview instead.
- Production proposal: the session’s preview manager owns preview IDs and emits changes when a preview stops or its process exits. Reconcile from its current list on reconnect. Do not equate an iframe error or a tab close with a stopped process. If one managed process serves multiple preview entries, remove the entries it owns when it exits.
- This mockup uses fake pages and local state. Stop simulates the resulting UI change without running or stopping a real process. The composer does not invoke an agent. Page inspection and agent interaction remain out of scope for this mockup.
- Approval: user said “mockup approved” for revision 3. Preserve this prototype as the design reference.
