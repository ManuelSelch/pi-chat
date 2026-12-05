# Widget browser action
- Revision: 2. Status: approved.
- Goal: Browser contributes an explicit action beside an existing widget HTTP(S) link.
- Preserve the external link and widget disclosure. No preview extension changes.
- Clicking **Open in sidebar** reveals/selects Browser and navigates to the link for the originating session.
- Placement: compact icon-only Browser action beside the link, without tooltip and with accessible name “Open in sidebar”; wraps on narrow layouts.
- Without Browser, no additional action: [state](http://localhost:5173/widget-browser/?state=no-plugin).
- Fake content: no server process, actual iframe, plugin registration, URL validation or session state. Sidebar mocks the destination; mobile replaces the transcript.
- Approval: user approved revision 2; no tooltips per explicit user preference. Approved source preserved.
