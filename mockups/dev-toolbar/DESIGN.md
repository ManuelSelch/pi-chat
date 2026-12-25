# Shared mockup dev toolbar

- Revision: 4. Status: approved.
- Approval evidence: user said “clean approved. now update the mockup skill and include a template for this dev toolbar”. Approved source: Git commit `c39abd0`.
- Scope: adapt this session's two mockup pages to one preview window. Approved toolbar is being extracted into the mockup-first skill's reusable template.
- Reference: inspected CSMM's `frontend/src/dev-tools/toolbar.tsx`, `dev-tools.tsx`, and `toolbar-button.tsx`: floating dark pill, expanding tools, panel above, accessible icon controls, reduced-motion support.

## Use

- Open `/` once. The bottom-right tool button expands/collapses four actionable icons: Pages, Variants, States, Options. No decorative icon or persistent page label.
- Pages uses a single browser-window icon, not overlapping sheets. Menus match CSMM's `panel.tsx`: #1a1a1a background, no border, 16px corners, 8px padding, tight rows, muted headings, blue selection accents. Options uses an inline Git-state selector and compact toggles.
- Each icon opens only its compact menu; only one menu is open at a time. Closing the toolbar closes its menus. No oversized all-in-one panel or hover tooltips.
- Pages lists active mockups and pinned references. Archive opens the hidden list without changing the displayed mockup. Shared links still open archived pages. Variants shows approval and revision context; States selects the review state.
- Options contains only page-specific settings and toggles. All selections update the same preview window.
- No reload/reset button; browser reload remains available.
- Selection is in the host URL for reload, sharing, and browser back/forward. Per-page selections are remembered in React state while switching pages; no browser storage.
- Toolbar opens initially for discoverability. Its open state and selections survive ordinary React Fast Refresh, not a full reload.
- Agentation remains inside the displayed page for native element/source annotations; embedded mode places it bottom-left, opposite the dev toolbar. Existing page-specific mockup controls are hidden in embedded mode.

## Implementation

- In [`registry.ts`](registry.ts), set `archived: true` at closeout to move a page out of Pages, or `pinned: true` to keep a reference at the top even if archived. These flags are independent of design approval and do not delete files. Omit the flags for a normal active page.
- `DevToolbar.tsx` owns shared presentation. `MockupPreview.tsx` owns selection/history and a same-origin iframe.
- Iframe isolation keeps the existing mockups' global CSS, React roots, Mantine themes, and Agentation instances from conflicting.
- Changing a setting reloads the frame intentionally: local conversation interactions reset, while selected controls remain. No cross-frame messaging, backend, persistence, or application router.
- Lifecycle options include Git risk; toggles include sidebar and already-merged state. Organization includes its variants, existing review states, and sidebar toggle.
- Registry marks only lifecycle header-menu variant as approved design revision 6. Other lifecycle variants are alternatives; organization is superseded. Toolbar changes do not reopen or grant production approval.
- Original URLs and source remain available. Approved application-layout source is identified by Git commit `3226204`; later edits only add review query inputs/embedding presentation.
- No production code, project dependencies, or skill files changed. HTTP/module checks are not browser interaction or visual verification.
