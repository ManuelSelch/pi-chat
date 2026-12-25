# Files and Changes workspace

- Revision 8, **approved** for page `unified-file-explorer`, variant `slim-rail`. Approval: user replied “yes approved.” after reviewing the compact open tree and narrow overlay. The `folder` variant (beside Wrap) remains an unapproved comparison.
- The user approved the Folder icon in revision 5 (“folder looks best. approved”). In the slim-rail variant, collapsed Files and Changes show a 32 px rail at any panel width. When open, the Folder button keeps its position beside the filter and the rail takes up no separate column. The tree opens at 210 px by default and overlays content on narrow panels.
- One explorer layout across Files, Changes, and explicit file tabs. The explorer starts with the filter, with no heading or count badge. Share dock width, visibility and folder expansion. Keep selection, filters, and explorer scroll separate for Files and Changes.
- Files and explicit file tabs always use folders. Only Changes retains the Folders / Categories switch, and its choice does not affect Files.
- Changes shows a compact Git status on file rows. Change counts sit with the diff, not in every row. The comparison strip stays in the content pane so the explorer does not shift between views.
- Files opens source in place, including the initial empty viewer. The file header's **Open in tab** action creates a separate tab intentionally. Returning to Files restores its selection. In an explicit file tab, browsing to another file returns to the Files workspace and leaves the explicit tab open.
- Browser and Terminal render no explorer rail, toolbar controls, or reserved slot. Tabs stay left-aligned, and the file tree returns to its remembered dock state when switching back.
- At narrow panel widths, the same control opens an overlay; selection, Escape, the backdrop or switching tabs dismisses it without changing the remembered dock preference.
- Review states: Expanded panel, Beside chat, No changes. Layout switch lives in the app header. Shared preview settings reload the iframe and reset local interactions.
- Fake project, diff, browser page and terminal output; no I/O, live browsing, command execution, comparison switching, Markdown rendering, comments, delivery, or live chat. Their omission is not a request to remove those behaviors. Existing external file/line-link routing is not modeled.
