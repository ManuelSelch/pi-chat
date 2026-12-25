# Files and Changes workspace

- Revision 5, **in review**. Page `unified-file-explorer`. No approval recorded.
- Icon variants: current tree (`shared-explorer`), left sidebar (`left-sidebar`), sidebar with expand/collapse arrows (`sidebar-arrows`), and folder (`folder`). Same slot, active color and toggle behavior in every variant.
- Icon choice: user approved Folder in revision 5 (“folder looks best. approved”). Toolbar placement remains in review: the user flagged the empty leading slot on tabs without a tree.
- One leading tree button and one explorer layout across Files, Changes, and explicit file tabs. The explorer starts with the filter, with no heading or count badge. Share dock width, visibility and folder expansion. Keep selection, filters, and explorer scroll separate for Files and Changes.
- Files and explicit file tabs always use folders. Only Changes retains the Folders / Categories switch, and its choice does not affect Files.
- Changes shows a compact Git status on file rows. Change counts sit with the diff, not in every row. The comparison strip stays in the content pane so the explorer does not shift between views.
- Files opens source in place, including the initial empty viewer. The file header's **Open in tab** action creates a separate tab intentionally. Returning to Files restores its selection. In an explicit file tab, browsing to another file returns to the Files workspace and leaves the explicit tab open.
- On the sample Browser and Terminal tabs, the file-tree and wrap buttons are absent, but their toolbar slots keep the tabs from shifting. The file tree returns to its remembered dock state when switching back.
- At narrow panel widths, the same control opens an overlay; selection, Escape, the backdrop or switching tabs dismisses it without changing the remembered dock preference.
- Review states: Expanded panel, Beside chat, No changes. Layout switch lives in the app header. Shared preview settings reload the iframe and reset local interactions.
- Fake project, diff, browser page and terminal output; no I/O, live browsing, command execution, comparison switching, Markdown rendering, comments, delivery, or live chat. Their omission is not a request to remove those behaviors. Existing external file/line-link routing is not modeled.
