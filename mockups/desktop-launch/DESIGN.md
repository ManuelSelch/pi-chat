# PIC-30: macOS launch and rebuild

- **Review:** Desktop launch, native menu, and rebuild feedback. Variant: Native shell. Revision: 1, approved. The user explicitly approved revision 1 in chat.
- **Preserve:** Existing workspace and protocol; only the outer window and developer interaction change. The workspace here is a stand-in, not a redesign.
- **Launch:** The Dock opens Home without creating a session. Startup errors offer Retry and Show Logs.
- **Rebuild:** The dev-only menu action builds without blocking the conversation. Confirm before interrupting an active run at restart. Reopen the same saved conversation after success; never replay tools. Failed builds leave the old app usable.
- **Limits:** Browser simulation only. No native process, build, menu, or persistent session. Shared toolbar state changes reset the simulation.
