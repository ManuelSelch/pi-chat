# README showcase capture

- Run `npm run capture:readme` from the repository root. It builds and captures the real frontend with scripted replies. Requires installed dependencies, Playwright Chromium (`npx playwright install chromium`), and a POSIX host with `lsof` and `ps` for the Managed App.
- Use `-- --skip-build` to reuse the current build or `-- --output /tmp/pi-make-showcase` to review captures separately. Relative output paths resolve from `packages/pi-make`. Run serially with anything else that rebuilds the frontend.
- Run agent-owned captures only when requested. The command does not edit either README.

## Outputs

- Default directory: `packages/pi-make/docs/images/showcase/`.
- `workspace.png`: active conversation, linked source and inline review draft.
- `changes.png`: shared explorer, real Git diff against `main` and saved comment.
- `worktrees.png`: Home launcher with a repository, branch name and base selected. The script creates the linked checkout before capturing the Managed App.
- `managed-app.png`: named Dashboard tab in the linked worktree, after a real iframe health-check interaction.
- `native-prompt.png`: cropped Markdown question with one answer selected; minimize/reopen and Stop are also checked.
- `saved-servers.png`: cropped server picker with two fictional profiles; no server switch is attempted.
- `home.png`: Home with project navigation, a ready worktree session, and an expanded Later section showing a parked session.
- `manifest.json`: capture settings and image inventory, written last. A failed run can leave partial images without a success manifest.

## Isolation and verification

- [Entry point](../../scripts/capture-readme.ts) owns the build, browser, capture checks and output inventory. [Fixtures](../../scripts/readme-showcase/fixtures.ts) own demo content and the loopback dashboard recipe.
- The script uses a private agent directory, private Managed App configuration, a fresh browser context, and temporary Git projects. It does not use personal sessions, provider credentials or real remote servers. The temporary host owns the dashboard process and stops it on shutdown.
- Captures check for page errors and horizontal overflow, wait for fonts, and verify feature-specific UI. [Fixture tests](../../testing/infra-tests/showcase-fixtures.test.ts) cover temporary-project ownership and cleanup.
- Successful capture does not replace visual review at README width. Browser, fonts and platform can change pixels. Re-running overwrites the named files only.
