# File tree sidebar

- Revision 1, **approved** for implementation. Page: File tree sidebar; variants: Changes and Files. Approval: user replied “approved” to the revision 1 implementation request.
- Keep existing Folders/Categories organization and Changes filtering, status, counts and wide-panel hotspot bars. Use distinct folder glyphs, muted file icons, branch guides and a soft inset selection so filenames lead.
- Align added/deleted counts across nesting levels. Keep full-path accessible names and ellipsize long filenames first.
- Replace the corner grip with a full-height separator, with a larger hit area and a visible hover/focus state. Drag anywhere on the rail or focus it and use Left/Right. Home/End reach the width limits.
- Keep the narrow overlay; selection, backdrop or Escape dismiss it. Preserve its narrower width and omit the resize separator there.
- Compact and overflowing trees, expanded and narrow viewer layouts use deterministic fake data. Source/diff bodies are illustrative, not editors; no filesystem, comment or preference persistence is implemented.
- Review: open/collapse folders; select a long filename; resize while the tree is full; check the same row styling in Files and the overlay at narrow width. Toolbar changes reset local interactions.
