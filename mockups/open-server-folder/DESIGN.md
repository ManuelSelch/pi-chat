# Open server folder (PIC-31)

- **Revision:** 9, compact picker. Approved for implementation by the user in chat (“approved”).
- **Scope:** Restyle the existing app-rendered server folder picker. Leave the local macOS native dialog and the connection/host-selection flows unchanged.
- **Layout:** Compact modal, editable path and Go, a breadcrumb row with Up/Home/Refresh/Hidden icons, scrollable folder rows, and a fixed action footer. On narrow screens the navigation controls wrap above the list.
- **Behavior to preserve:** Clicking a folder browses into it; Open starts a session in the current folder or a valid typed path. Parent, Home, Refresh, hidden folders, breadcrumbs, dismissal without opening, and errors stay available.
- **Interaction changes:** Enter in the path field does the same as Go: browse to the path without closing the dialog. More folders appear automatically near the bottom when scrolling. No custom arrow-key navigation or focus management; folder rows use ordinary buttons. The root is a clickable breadcrumb and the hidden toggle is an icon button.
- **Review:** Toolbar presets for populated, empty, loading, browse error, and disconnected states, plus dark/light appearance. Sample paths are fake; no filesystem or remote connection is used. The header X dismisses the modal without opening a folder; there is no duplicate Cancel button. Toolbar changes reset local interactions.
