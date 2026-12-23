# Full-page Settings and Files access

- **Revision 2, approved:** User explicitly replied “approved” to the revision 2 handoff (Files access variant). Settings shell for PIC-26 and Files permission controls for PIC-27. The existing approved modal mockup is untouched.
- **Layout:** Settings replaces the chat area, with section navigation and Back to chat. Narrow layouts move navigation to the top. Preferences, Plugins and Server illustrate placement, not a change to their production behavior.
- **Permissions:** Show only the Open and See labels and switches; the two permissions are independent. Proposed defaults are both off. Open changes the Files view without granting access to the current selection. See governs the current Files selection, not ordinary project read tools.
- **Review:** “Open only” starts with Open on and See off. Back to chat → send the sample prompt with Enter → README.md line 10 highlights beside the same chat. Select text, then Try See → Enter → denied; enable See in Settings and try again → selected text. “No active view” simulates a detached session with Open enabled.
- **Limits:** Mock data and local state only; the two sample prompts simulate calls without an agent, real Files navigation, or a permission boundary. Toolbar state changes reset local interactions. Browser and Terminal agent access are out of scope.
