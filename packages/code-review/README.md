# Shared code review
- Ordinary library, not a registered plugin: no provider, plugin declaration, RPC or feature state.
- `@manuelselch/pi-code-review/comments`: plain-value inline comment control shared by Files and Changes.
- `/delivery`: send a user message to a captured session and wait for acceptance plus its new exact user-message echo. Timeout/failure never automatically retries.
- `/rendering`: host-token theme/CSS and two-worker highlighting configuration shared by the separate full-file/diff renderer adapters.
- Feature packages own anchors, staleness rules, review drafts and message formatting. Neither viewer imports the other's internals.
- Browser consumers scan `dist/` for Tailwind classes and bundle `highlight.worker.js`. Root commands build this library before plugins and include its lint/typecheck/tests/artifacts/coverage.
