# Saved project dashboard

- **Revision:** 1 / saved-tab / approved. The user explicitly approved the reviewed mockup and requested a technical design explanation, not production implementation.
- **Goal:** Open a saved project dashboard from a session without asking the agent.
- **Placement:** Dashboard sits beside Files and Changes. A click starts it when stopped, or reveals it when running. The panel replaces chat at narrow widths and can be expanded.
- **Post-approval requirement:** Omit the URL/address row from the production widget view. The URL is launch configuration, visible only in setup details. The approved mockup source is preserved as reviewed.
- **Lifecycle:** Switching between sample sessions in the same checkout preserves the tab and running instance. Hiding or switching away does not stop it. The Dashboard menu shows the recipe or stops the service. A failed launch offers retry and logs.
- **States:** Not started, running, and failed in the review toolbar; the no-start state transitions through a short simulated launch.
- **Scope:** Sample project, dashboard content, commands and logs are illustrative. No commands, network calls or persistent writes. This explores opening an already-saved dashboard; authoring and approval are not part of this mockup.
- **Review:** Is an always-visible project tab the right entry point, and should selecting it start a stopped dashboard immediately?
