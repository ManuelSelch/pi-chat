# Shared mockup dev toolbar

- Visual baseline: revision 4, approved.
- Approval evidence: user said “clean approved. now update the mockup skill and include a template for this dev toolbar”. Approved source: Git commit `c39abd0`.
- Scope: adapt this session's two mockup pages to one preview window. Approved toolbar is being extracted into the mockup-first skill's reusable template.
- Reference: inspected CSMM's `frontend/src/dev-tools/toolbar.tsx`, `dev-tools.tsx`, and `toolbar-button.tsx`: floating dark pill, expanding tools, panel above, accessible icon controls, reduced-motion support.

## Use

- Open `/` once. The bottom-right tool button expands/collapses four actionable icons: Pages, Variants, States, Options. No decorative icon or persistent page label.
- Pages uses a single browser-window icon, not overlapping sheets. Menus match CSMM's `panel.tsx`: #1a1a1a background, no border, 16px corners, 8px padding, tight rows, muted headings, blue selection accents. Options uses an inline Git-state selector and compact toggles.
- Each icon opens only its compact menu; only one menu is open at a time. Closing the toolbar closes its menus. No oversized all-in-one panel or hover tooltips.
- Pages and Archive sort by label, with pinned references first in Pages. Archive opens the hidden list without changing the displayed mockup. Shared links still open archived pages. Variants shows approval and revision context; States selects the review state.
- Options contains only page-specific settings and toggles. All selections update the same preview window.
- No reload/reset button; browser reload remains available.
- Selection is in the host URL for reload, sharing, and browser back/forward. Per-page selections are remembered in React state while switching pages; no browser storage.
- Toolbar opens initially for discoverability. Its open state and selections survive ordinary React Fast Refresh, not a full reload.
- Agentation remains inside the displayed page for native element/source annotations; embedded mode places it bottom-left, opposite the dev toolbar. Existing page-specific mockup controls are hidden in embedded mode.

## Implementation

- Add `<page-id>.mockup.json` next to a mockup's `index.html`; see the [project dashboard manifest](../project-dashboard/project-dashboard.mockup.json). Vite discovers manifests automatically. The filename supplies the stable page ID; the parent folder supplies the preview URL. Separate manifests may share one preview folder.
- Set `"archived": true` to hide a retained preview from Pages, or `"pinned": true` to keep it at the top even if archived. After a feature ships and is accepted, remove its mockup unless it still serves as a design reference. Git history retains the original source.
- Run `npm test` from `mockups/` to verify unique IDs, existing preview files, and URL behavior.
- `DevToolbar.tsx` owns shared presentation. `MockupPreview.tsx` owns selection/history and a same-origin iframe.
- Iframe isolation keeps the existing mockups' global CSS, React roots, Mantine themes, and Agentation instances from conflicting.
- Changing a setting reloads the frame intentionally: local conversation interactions reset, while selected controls remain. No cross-frame messaging, backend, persistence, or application router.
- Approval metadata lives with the mockup manifest. Toolbar changes do not reopen or grant production approval.
- Retained mockups keep their direct URLs. The earlier application-layout source is available in Git at `3226204`.
- This toolbar is development-only. HTTP/module checks are not browser interaction or visual verification.
