# Development

## Workspace workflow

- Requires Node >=22.19; CI uses Node 24. Git-backed plugins and diagnostics use system Git at `/usr/bin/git`, not an executable from `PATH`.
- Install once at the root with `npm ci --ignore-scripts`.
- `npm run dev` builds dependencies and watches SDK/plugin/Server compilation, the Chat backend and Vite.
- `npm run build` builds SDK → shared library/plugins → Server → test harness → Chat once. `npm start` runs Chat from its package directory.
- Chat's package-local `build` delegates to this root composition; `build:app` only compiles Chat. Tests and package verification consume existing artifacts without build hooks. No sibling checkout, candidate archive or Swift toolchain is required.
- The root manifest is private and contains orchestration only. Runtime dependencies, the Pi extension declaration, configs, assets, examples, mockups, retained plans and application tests belong to `packages/pi-make`.
- [Workspace layout and history](monorepo.md), [Chat development](../packages/pi-make/docs/development.md), [Server](../packages/pi-server/README.md), [SDK](../packages/pi-sdk-typescript/README.md).

## Verification

- Run the root Pi pipeline for lint, architecture, tooling, build, Chat tests, SDK/plugin/Server typing/tests, isolated tarball consumers, protocol drift, browser tests and production restart smoke.
- `npm run verify:architecture` runs the [Server diagram contract](../packages/pi-server/docs/ARCHITECTURE.md#diagram-contract-and-verification), also checked in CI. It needs no build.
- Build once with `npm run build` before running individual verification suites; repeat only when inputs change. Focused commands: `npm test -- <filter>`, `npm run test:packages`, `npm run verify:packages`, `npm run verify:protocol`, `npm run test:e2e`, `npm run test:production-smoke`.
- After installing dependencies, run `./node_modules/.bin/playwright install chromium` from the root to install Chromium for browser tests.
- Browser failure screenshots (including trace screenshots) are opt-in: set `PI_CHAT_TEST_SCREENSHOTS=1` only when capture is requested; default traces retain DOM diagnostics without images.
- Chat keeps colocated module tests plus package-local cross-feature scenarios and drivers. See the [testing guide](../packages/pi-make/testing/README.md).
- Swift unit/probe and real-server compatibility tests remain in the separate [Swift SDK repository](https://github.com/ManuelSelch/pi-sdk-swift/tree/main/integration).
- Run suites serially when they share compiled assets; production restart smoke intentionally rebuilds them.
- [Journey performance diagnostics and baseline](performance/README.md) measure production assets; local-history modes are opt-in and read-only.

## Mutation testing

- Run from the root after installing dependencies. Mutation runs are on demand, outside the Pi pipeline and CI. The registered scopes need no build or browser.
- List scopes with `npm run test:mutation -- --list`. Run one with `npm run test:mutation -- inbox`, a package with `npm run test:mutation -- --package pi-sdk-typescript`, or all registered scopes with `npm run test:mutation -- --all`.
- Add modules to the [inventory](../config/mutation-modules.json) with explicit source and test paths. Each scope runs separately and writes its own HTML and JSON to `reports/mutation/<module>.*`.
- An optional `minimumScore` gates that scope only. Inbox fails below 80%; SDK session state is report-only. Batches run serially and exit nonzero if any scope fails.
- Use the JSON report to identify survivors that change expected behavior. Verify that new tests kill those specific mutants; do not add assertions solely to improve the score.

## CI and static analysis

- The root [workflow](../.github/workflows/tests.yml) shares the compiled workspace, test harness, generated plugin catalogs and Linux terminal binding with unit, package and E2E jobs. Production smoke deliberately rebuilds as part of restart verification.
- Vitest and Playwright configurations cap test workers at 2. Chat's Vitest projects inherit the shared package cap; plugins inherit their shared configuration.
- The unit job installs Chromium's headless shell from the lockfile. E2E uses the matching Playwright container and installs Nano for the terminal editor scenario.
- Only GitHub Actions enables coverage by default. Chat unit, workspace package and browser jobs publish repository-relative LCOV reports for Sonar. Chat unit coverage also collects line hits from detached lifecycle helpers with Node’s test runner; branch counts still come from Vitest. The local Pi suites use uninstrumented builds and tests. To reproduce CI coverage locally, build with `PI_CHAT_COVERAGE=1 npm run build`, then run `npm run test:coverage`, `npm run test:packages:coverage` and `npm run test:e2e:coverage`.
- Sonar waits for Chat unit/E2E and package verification, then waits for its quality gate. SonarQube Cloud uses organization `manuelselch` from `sonar-project.properties`. The workflow sets the SonarQube display name to `pi-chat`. Configure the Actions variable `SONAR_PROJECT_KEY=ManuelSelch_pi-chat` and secrets `SONAR_HOST_URL=https://sonarcloud.io` and `SONAR_TOKEN` (a Cloud token with analysis permission). Scanning runs only on pushes to `main`. Local tests do not prove a remote quality gate passed.

## Runtime and extension development

- The Chat backend owns `PI_CHAT_*` settings, assets, logs, identity/version routes and graceful shutdown. Its detached lifecycle helper receives jobs over parent IPC after lock handoff, never CLI JSON, and owns launch intent, child records and replacement. Server owns execution, sessions, persistence and host plugins; SDK owns protocol and client projections.
- Register the Pi extension from `packages/pi-make` rather than the private workspace root. `PI_CHAT_HOME`, when set, points to that package directory.
- Chat's managed restart installs dependencies and builds in the registered checkout before stopping/relaunching the child. The helper survives host shutdown and recovers stopped/crashed servers; failed builds retain the current server, but dependency changes have no rollback guarantee.
- Consumers use compiled public package exports, never private source aliases. Chat's Vitest externalization preserves this boundary for workspace symlinks.
- Server diagnostics live in `packages/pi-server/scripts`; Chat screenshot tooling lives in `packages/pi-make/scripts`.

## Documentation and scenarios

- Keep system architecture and development here in `docs/`; package-specific guides live alongside their owners.
- Preserve executable scenarios and driver assertions as behavioral contracts. Mechanical relocation does not authorize weakening assertions or changing user journeys.
- Retained Chat plans and approved mockups move with Chat, not into system docs. Do not delete them without acceptance and cleanup authorization.
- Maintain code and current-system docs together. Temporary proposals are not documentation of implemented reality.
