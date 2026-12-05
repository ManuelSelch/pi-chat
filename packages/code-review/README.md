# Shared code review
- Ordinary library, not a registered plugin: no provider, plugin declaration, RPC or feature state.
- `@manuelselch/pi-code-review/comments`: plain-value inline comment control shared by Files and Changes.
- `/delivery`: send a user message to a captured session and wait for acceptance plus its new exact user-message echo. Timeout/failure never automatically retries.
- `/navigation`: shared compact tree rows, category icons, filename/parent-path identity and responsive explorer layout for both viewers. The default Files layout opens overlay navigation below 620px panel width; the Changes variant uses a wider resizable tree and opens its overlay at 760px or below. A tree button opens the overlay; selection/backdrop/Escape dismisses it without remounting source. Explorer scrollbars are hidden without disabling wheel/trackpad/keyboard scrolling.
- `/file-kind`: framework-free source/test/doc/config classification; diff grouping and Files icons use the same rules. Feature packages still own their tree data, expansion and selection.
- `/rendering`: host-token theme/CSS and two-worker highlighting configuration shared by the separate full-file/diff renderer adapters.
- Feature packages own anchors, staleness rules, review drafts and message formatting. Neither viewer imports the other's internals.
- Browser consumers scan `dist/` for Tailwind classes and bundle `highlight.worker.js`. Root commands build this library before plugins and include its lint/typecheck/tests/artifacts/coverage.
