# README showcase capture

- Run `npm run capture:readme` from the repository root to build and capture the real frontend with scripted model replies. Requires installed dependencies and Playwright Chromium (`npx playwright install chromium`).
- Use `npm run capture:readme -- --skip-build` to reuse the current build, or `--output /tmp/pi-chat-showcase` for a separate output directory. Relative output paths resolve from `packages/pi-chat`, independently of the invoking shell.
- The build compiles the source-only test harness automatically. Run serially with other workflows that rebuild the same frontend.
- This command launches a headless browser and creates screenshots; run agent-owned captures only when requested.

## Ownership and isolation

- [Entry point](../../scripts/capture-readme.ts) owns arguments, build, browser lifecycle, capture assertions and output inventory.
- [Demo fixtures](../../scripts/readme-showcase/fixtures.ts) own sample replies, skill, native question, temporary Git project and loopback sample-app server. Existing application drivers own session navigation and panel actions.
- The command sets a private agent directory before SDK imports and uses an ephemeral loopback server and temporary projects. It does not connect to personal sessions, the user's running server, provider credentials or live models.
- Model replies are scripted; transport, rendering, skill reads, Git comparisons and native prompts use real application code. Fixture Git writes are guarded to the driver's temporary demo directories.
- Driver/server, browser and agent-directory cleanup are attempted even after failure. The browser exits after capture; no application preview server remains running.

## Outputs

- Default directory: `packages/pi-chat/docs/images/showcase/`.
- `workspace.png`: dark workspace with highlighted Markdown, table, expanded tool group and Sessions sidebar.
- `projects.png`: current Sessions navigation, retaining the existing asset filename.
- `quick-switcher.png`: session results with every option in the viewport.
- `light.png`: the same workspace following system light appearance.
- `files.png`: linked source, line selection and an inline review draft beside chat.
- `changes.png`: real Git diff against `main` and a saved review comment.
- `browser.png`: interactive sample dashboard embedded through the real Browser plugin; the capture clicks its health-check button and verifies the result. The sample app server shuts down during cleanup.
- `native-prompt.png`: Markdown question with a selected answer; capture also checks minimize/reopen preservation and Stop recovery.
- `pi-chat-showcase.png`: existing 2400-pixel-wide Product first composition of workspace, navigation, switcher and light mode.
- `preview.html`: self-contained composition for local inspection, ignored by Git.
- `manifest.json`: capture settings and complete inventory, written last after checks succeed. The previous manifest is removed before new images are written; failed runs can leave partial images without a success manifest.

## Verification boundaries

- Each capture checks browser errors, horizontal overflow and intended UI content; cropped navigation/switcher targets must fit fully in the viewport. Font loading and composition image decoding finish before capture.
- [Assembly tests](../../testing/infra-tests/readme-showcase.test.ts) cover offline image ordering, labels, fitting and input validation; [fixture tests](../../testing/infra-tests/showcase-fixtures.test.ts) cover existing temporary-project cleanup.
- A successful command verifies image generation and its embedded UI checks, not human visual acceptance. Committed PNGs do not prove later UI revisions; regenerate after changes. Browser/font/platform differences can change pixels.
- Re-running overwrites the named files, not unrelated legacy assets, and does not edit README automatically. Only the root README embeds the generated images.
