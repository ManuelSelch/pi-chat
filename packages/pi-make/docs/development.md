# Chat development

- Run workspace installation and shared verification from the repository root; see the [system development guide](../../../docs/development.md).
- Chat commands run in this package directory: `npm run dev`, `npm run build`, `npm test`, `npm run test:e2e`, `npm run test:production-smoke`.
- Run `npm run build` once before tests; it delegates to root composition and compiles the source-only test harness using resolved package paths. `build:app` builds Chat only. Tests and package checks reuse existing artifacts without implicit rebuilds.
- `dist/` and browser artifacts belong here. No generated output is committed.
- ESLint, TypeScript, Vite, Vitest and Playwright configuration belong here. Paths below are relative to this package.
- Use `npm run capture:readme` only for explicitly requested screenshot capture; see the [capture guide](readme-showcase/CAPTURE.md).

## Frontend organization

- Follows [Bulletproof React’s folder conventions](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md), without changing runtime behavior or existing dependency boundaries.
- `src/web/app/` owns startup, composition, transport binding (`lib/`), application state (`stores/`), hooks, shell and overlays.
- Session navigation has one path: `sessions/inbox/`. The retired tabs/Projects UI and its preference hooks are removed; SDK-backed runtime inventory still uses existing internal `tabs` names.
- `src/web/features/` contains `chat/`, `sessions/`, `settings/` and `extensions/`. Each retains its capability modules, such as `sessions/inbox/` and `chat/composer/`.
- Within a capability, `components/` owns views and containers, `hooks/` owns React coordination, `stores/` owns stateful providers, `lib/` owns storage/I/O adapters and `utils/` owns pure rules. Only needed folders exist; there are no `domain/`, `infra/` or nested feature `app/` layers.
- Shared `components/`, `hooks/`, `config/`, `lib/`, `types/` and `utils/` sit directly under `src/web/`. Shared primitives and theme modules do not import app or feature presentation.
- Keep `*Container` names for state/context wiring and `*View`/prop-driven components for presentation. A container is not necessarily a navigable page; existing Home/Inbox page components retain their names. CSS modules stay beside their components.
- Module tests and local fixtures live in `__test__/` inside their module, for example `features/chat/composer/__test__/`. Cross-feature scenarios, reusable drivers and runner setup live in this package's `testing/`.
- Prefer direct file imports. Server settings retains its existing entry at `features/settings/server/index.ts`; feature containers may still use app wiring.
- ESLint checks literal imports, re-exports and loader calls in Chat code and tooling: consume other workspaces through public exports, keep Node and host entries out of browser code, and keep app and feature imports out of shared UI. Browser test files may still use Node fixtures.
- Browser TypeScript also runs React’s `rules-of-hooks` and `exhaustive-deps`. Keep dependencies explicit without broadening when effects run or recreating stable subscriptions.
- `usePiChatStore` coordinates endpoint, SDK lifetime, Inbox and prompt presentation. `AppControllerProvider` supplies one stable store beneath the existing theme/draft/file-action ancestry. Containers use cached selectors; composer and prompt reconciliation do not subscribe to assistant text. Rich prompts reuse chat’s lazy Markdown renderer.
- The shared archive flow offers the first available plugin archive option, unchecked. The Inbox retains archive progress and errors; the plugin owns option eligibility, the selected operation, and any post-archive cleanup warning. See [Managed Apps](../../../plugins/browser/docs/project-widgets.md#ownership-and-limits).
- `AppOverlays` assembles prompts, session navigation, plugin overlays and Settings. `WorkspaceNavigationContainer` owns one modal for Quick Switcher and Settings; view changes retain the portal, backdrop and search subtree, with explicit focus handoff. Feature containers remain mounted while closed; Settings owns preferences independently of navigation updates. Chime playback belongs to the independent [chimes plugin provider](../../../plugins/chimes/README.md), not the modal lifetime. App owns Home/transcript selection, responsive workspace geometry and composer height. Home keeps the Pi Make masthead above session activity. The inbox groups Blocked, Ready, Working, and Later; it leads with the linked worktree branch or project and shows conversation subtitles only for shared checkouts. Quick Switcher remains an overlay on both views. The transcript renders no welcome content before the first message.
- Global layer order, Markdown styles, widget container queries and shared animations remain in `app/styles.css`; widget rendering, geometry and placement remain separate modules under `features/extensions/widgets/`.

See the [architecture overview](../../../docs/architecture.md) for state ownership and runtime flow, and the [testing guide](../testing/README.md) for placement and workflow coverage.
