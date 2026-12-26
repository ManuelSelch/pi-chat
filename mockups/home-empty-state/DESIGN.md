# Home empty state

- **Revision:** 3, focused variant, in review. No approval yet.
- **Scope:** Keep the existing inbox layout when sessions are active: Ready cards, collapsible Working and Later, and Blocked if present. Preserve the dark window chrome and sidebar.
- **States:** Populated inbox, Later only, and completely empty. With no active sessions, center the Pi Make mark (copied from `packages/pi-make/public/pi.svg`) above “Let’s cook.” Retain the normal Later section below it if there are saved sessions.
- **Action:** Home has no new-session button. Starting a session requires choosing a project first; project selection and the production plugin launcher are outside this mockup.
- **Limits:** Open, resume, park, and archive are local simulations. No real sessions, projects, settings, backend, or native window behavior.
