# Home empty state

- **Revision:** 8, focused variant, in review. No approval yet.
- **Scope:** Match the production order: red Blocked first, green Ready second, then collapsible orange Working and gray Later. Hide empty groups. Keep compact rows grouped by section on a shared grid. Reserve space for row actions so metadata stays aligned when actions are unavailable. Lead with the worktree branch (or project for its default checkout). Show the session title as secondary text only when multiple sessions share that checkout, including across inbox groups. In narrow panes, place it directly after the project name without reserving a fixed project column.
- **States:** Populated inbox, Later only, completely empty, and eight running sessions with Working expanded for review, including implementation and review sessions in the same worktree. All use the Pi Make mark (copied from `packages/pi-make/public/pi.svg`) above “Let’s cook.” The masthead moves up and takes less space when there is an inbox below it.
- **Action:** Home has no new-session button. Starting a session requires choosing a project first; project selection and the production plugin launcher are outside this mockup.
- **Limits:** Open, resume, park, and archive are local simulations. No real sessions, projects, settings, backend, or native window behavior.
