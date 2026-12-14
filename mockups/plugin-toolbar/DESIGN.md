# Plugin toolbar

- **Revision:** 2, sidebar-row variant, approved by the user for implementation after removing the loading cursor.
- **Placement:** Active panel actions at the right of the tabs. Compact tabs center each icon in a square hit area; tabs scroll if the row is too narrow. Toolbar actions stay visible.
- **Proposed moves:** Files refresh, Changes refresh, Usage rescan, and Activity refresh join the row. Tasks refresh/settings, Browser address/reload, and Terminal restart/stop stay in the row with shared sizing. Terminal restart is not a data refresh.
- **Keep local:** File selection, source/preview, wrap and commenting; comparison inputs; usage/activity filters; contextual errors and retry affordances. Plugins without a sidebar panel are unchanged.
- **Shared refresh:** Idle icon, same-size spinner while busy (blocks repeat activation without changing the cursor to a loading cursor), retry icon on failure. Error details remain in the panel. Plugins keep ownership of operations and state; do not infer iframe errors from refresh UI.
- **Review:** Use the States menu to preview a Files load or failure. The loading preset is held for inspection; a click-triggered refresh completes after a short delay. Retry works in both the row and error message.
- **Prototype only:** Sample data, no backend or navigation, reduced panel contents. Browser URL edits only update the sample display. The width menu resets local interactions.
