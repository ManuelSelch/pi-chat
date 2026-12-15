export type Source = { kind: string; line: number; quote: string };
export type Claim = { text: string; sources?: number[]; inferred?: boolean };
export type ReviewCase = {
  id: string;
  title: string;
  worktree: string;
  expected: Claim;
  observed: Claim;
  coverage: Claim;
  prevention: Claim;
  evidence: Source[];
};

// Short, adapted sample quotes. No production session data or file paths are loaded.
export const cases: ReviewCase[] = [
  {
    id: "archive", title: "Archived session stays in the sidebar", worktree: "worktree-lifecycle-menu",
    expected: { text: "Merge and remove archives the current session. It should leave the active sidebar.", sources: [0, 1] },
    observed: { text: "The archived session could no longer be opened, but its sidebar row stayed visible.", sources: [2] },
    coverage: { text: "The green tests checked session closure and the confirmation dialog, not the sidebar row. The later fix refreshed the sidebar’s session catalogue.", sources: [1, 3], inferred: true },
    prevention: { text: "Start with the session visible, choose Merge and remove, then assert that the same row disappears without reloading.", sources: [2, 3] },
    evidence: [
      { kind: "Request", line: 5, quote: "Removing the current worktree should also archive the current session." },
      { kind: "Handoff & verification", line: 339, quote: "The pipeline passed. Plugin UI scenarios check that the confirmation closes, with no new session created or focused." },
      { kind: "User feedback", line: 340, quote: "The session got archived and I cannot open it anymore but the session is still visible." },
      { kind: "Later fix", line: 481, quote: "The plugin path published only open sessions. After refreshing the catalogue, the archived session disappeared in the browser recheck." },
    ],
  },
  {
    id: "safari", title: "Tab shortcuts don’t work in Safari", worktree: "tab-shortcuts",
    expected: { text: "Command–1 and Command–2 select the first and second Pi Chat tabs. The request did not name Safari.", sources: [0] },
    observed: { text: "Neither shortcut switched Pi Chat tabs in Safari, including the Dock web app.", sources: [2, 3] },
    coverage: { text: "The focused tests exercised the handler after it received an event. They didn’t establish whether Safari would deliver a physical keystroke.", sources: [1, 2], inferred: true },
    prevention: { text: "Open two tabs in real Safari, press the candidate chord, and check which Pi Chat session is selected. Repeat in Dock mode only if it’s supported.", sources: [2, 3] },
    evidence: [
      { kind: "Request", line: 7, quote: "Can I support shortcuts for tab switching? Like cmd+1 / cmd+2 for tab 1 or tab 2?" },
      { kind: "Handoff & verification", line: 132, quote: "Added tests for platform detection and handler behavior. 14 focused tests, TypeScript, and build passed." },
      { kind: "User feedback", line: 173, quote: "cmd+1 and cmd+2 does not work in safari" },
      { kind: "Dock follow-up", line: 186, quote: "tried. did not work" },
    ],
  },
  {
    id: "preview", title: "Usage tab missing from the preview", worktree: "token-usage",
    expected: { text: "The review preview should render the new Usage tab.", sources: [0] },
    observed: { text: "The user opened the preview and could not see the Usage tab.", sources: [1] },
    coverage: { text: "A successful page response did not establish that it was connected to this worktree’s server.", sources: [0, 2], inferred: true },
    prevention: { text: "Before sharing the link, verify the Usage tab is visible against the backend used by that preview.", sources: [1, 2] },
    evidence: [
      { kind: "Handoff", line: 450, quote: "Implemented the new token usage side-panel plugin." },
      { kind: "User feedback", line: 451, quote: "I do not see the usage tab" },
      { kind: "Later fix", line: 472, quote: "The preview had reached another worktree’s backend. The preview now uses its own host and web ports." },
    ],
  },
  {
    id: "prefix", title: "Refactor branches retain their prefix", worktree: "session-worktree-labels",
    expected: { text: "Sidebar labels drop agreed prefixes such as feat/ and fix/.", sources: [0] },
    observed: { text: "A refactor/ branch kept its prefix.", sources: [1] },
    coverage: { text: "The listed prefixes matched the handoff. The evidence doesn’t show agreement to remove refactor/.", sources: [0, 1], inferred: true },
    prevention: { text: "If expanding the prefix list, agree on the accepted names first and add one refactor/ label example.", sources: [1] },
    evidence: [
      { kind: "Handoff", line: 60, quote: "Implemented prefix removal for feature/, feat/, fix/, and bugfix/." },
      { kind: "User feedback", line: 81, quote: "I have a refactor/ worktree name and refactor is not yet a known prefix." },
    ],
  },
  {
    id: "widgets", title: "Widget suggestion targeted the wrong width", worktree: "minimal-widgets",
    expected: { text: "Make widgets take less vertical space when the chat shares the screen with another app.", sources: [1] },
    observed: { text: "The proposal targeted people with a wide desktop dock instead.", sources: [0, 1] },
    coverage: { text: "This was a design clarification before the responsive grid was implemented. There is no failed delivery check in the excerpts.", sources: [0, 1, 2] },
    prevention: { text: "Ask for the cramped viewport or layout before suggesting a breakpoint or grid change.", sources: [1] },
    evidence: [
      { kind: "Proposal", line: 56, quote: "Enable two columns where the desktop dock has enough width." },
      { kind: "User feedback", line: 57, quote: "I need improvement when I use Pi Chat next to another app. Widgets above the composer fill a lot of the transcript space." },
      { kind: "Later handoff", line: 116, quote: "Implemented the responsive grid above the composer only." },
    ],
  },
];
