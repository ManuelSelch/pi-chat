# Open folder on macOS

- **Revision 1, approved.** Variant: Native sheet. The user explicitly approved this mockup in chat; production routing is a separate decision.
- **Goal:** Use the stock folder-only macOS Open panel as a sheet on the Pi Chat window. The desktop-managed server is the first proposed scope; browser and other server flows stay as they are.
- **Review:** Pick one directory with Open, or dismiss with Cancel. Production would pass the chosen path to existing session creation and server validation; neither prototype creates a session.
- **Browser mockup:** Fake folders and approximate styling only. Click to select, double-click or press Right Arrow to browse, and click Open or Cancel. The workspace is a stand-in. Toolbar changes reset local interactions.
- **Native demo:** From the repository root, run `swift mockups/open-folder-native/FolderSheetDemo.swift` in a macOS terminal. The sheet opens automatically. It uses the real local folder picker, shows only the chosen folder name in the demo window, and never modifies folders. Close the window to quit.
