# Using Pi Chat

## Keyboard shortcuts

| Shortcut | Effect |
| --- | --- |
| `⌘⇧O` / `Ctrl+Shift+O` | Quick Switcher: type a session or project name |
| `⌘O` / `Ctrl+O` | Same, in browsers that hand the key over (not Safari) |
| `⌘K` / `Ctrl+K` | Session actions (new, close, later, archive) plus every Pi slash command |
| `⌘B` / `Ctrl+B` | Toggle the desktop Sessions sidebar, including while composing; inactive during dialogs or pending prompts |
| `Esc` | Stop the current run; an open dialog or menu closes first |
| `Ctrl+C` | Clear the composer, unless text is selected so Copy still works |

## Sessions

- **Sessions** is the only navigation mode: a project-grouped sidebar on desktop and a modal drawer on phones. The header toggle shows/hides it; there is no tab bar or mode preference.
- Home combines search with **Blocked**, **Ready**, collapsed **Working** and collapsed **Later** activity. Empty groups are hidden. Enter on an untouched empty search starts a session.
- Use Home search or Quick Switcher to find sessions/projects; **Open folder…** in the action menu starts a session in another server folder. Folder paths stay hidden in search results but remain searchable.
- Selecting a live conversation focuses it; selecting saved history opens it. History is never reopened automatically. Session navigation does not answer or dismiss pending prompts.
- The header uses a status dot without text and direct action icons, with no overflow menu or New session button. Unavailable header actions are hidden; start sessions through Home search or Quick Switcher.
- The header close button and **Close Session** return Home. Empty idle runtimes are closed; nonempty sessions, background work and page-lifetime drafts remain available.
- An idle session without saved history shows **Close** instead of **Later** and **Archive** on its sidebar or drawer row.
- **Later** parks a saved idle conversation and closes its runtime if loaded. Membership is untimed and stored in this browser for this server. Resume explicitly reopens it; drafts survive parking/resuming until browser reload.
- **Archive Session** preserves the saved transcript but hides the conversation from the sidebar, Home and Quick Switcher. There is no Archived section, restore control, success notice or Undo action in Chat. Archived files are not deleted.
- Reloading the page starts at Home without closing open sessions. Reconnecting without a reload keeps the selected session when available.
- Closing a view, parking or archiving the selected conversation returns Home even with other sessions open. Background actions leave the current selection unchanged.
- New session, Close Session, Later, Archive Session, Open folder and Settings are shared by the composer and Quick Switcher. Type exact `/close`, `/later` or `/archive` commands, or use the action menu.
- In composer and Quick Switcher menus, Later and Archive remain listed but disabled for unsaved, running or blocked conversations. Titles come from Pi; there is no custom rename or delete-session command.
- Linked-worktree rows emphasize branch names; conversation subtitles appear when multiple conversations need disambiguation. Main checkouts emphasize conversation titles. Actual Git branch names and session identities are unchanged.
- The bottom gear opens a compact Settings modal matching the Quick Switcher. On phones it dismisses navigation. Preferences, server controls and a small Pi Chat version footer replace the former Settings drawer/cards; model/thinking/compaction controls remain session-owned.
- Opening **Settings** from Quick Switcher swaps the contents of the same open modal, with no second entrance animation or change in width/top position. Back restores the search, scope and selected result (or Home’s inline search); Escape, outside click or Close dismisses Settings. Existing keyboard shortcuts are unchanged.
- **Preferences** retains chimes, Agentation feedback and Compact transcript. Sidebar navigation, hidden paths and hidden archived history are fixed behavior; old stored preferences are ignored.
- Compact tool groups list normal tool names and one humanized name per MCP server (for example, `sonar_personal` becomes `Sonar Personal`), in first-use order. Call counts and expanded tool names/details are unchanged.

## Worktree handoffs

- **Continue planning in a feature worktree:** Ask the agent to create or locate the worktree and move this session there. Confirm the destination. After the current turn settles, Pi Chat follows the replacement session with the existing conversation and tools rooted at the worktree. The original saved transcript remains available.
- **Review a PR separately:** Ask the agent to check out the PR into a worktree and start a fresh review session with your review prompt or Pi slash command. Confirm the destination and first input. The review starts there and appears in Sessions and Quick Switcher without changing your current view.
- The session tools require an existing linked worktree of the same repository. They do not fetch, create, merge or delete checkouts. Only approve a checkout and kickoff you trust; Pi runs with the host user's permissions.

## Screenshot attachments

- Paste an image, drop it onto the composer, or use the paperclip. On macOS, ⌃⇧⌘4 captures a selected area to the clipboard; then paste with ⌘V.
- Previews are thumbnails only. Remove with ×; a failed upload offers Retry. PNG/JPEG/WebP, up to four images, 5 MiB each and 8 MiB total.
- Send with text or on their own, using an image-capable model. Images may steer an ongoing run, but cannot accompany slash/shell commands. Those commands still work normally without images.
- Draft images remain with their session while switching views. Reloading the browser discards unsent drafts. Sent images remain in Pi’s saved history.
- Failed or uncertain sends retain the draft. Check the transcript before explicitly resending; queued steering can take longer than the confirmation window. No automatic resend occurs.

## Changes panel

- With a transcript open, toggle **Changes** using the header’s sidebar icon. Each session remembers its closed, split or expanded mode and selected tab while the page is open; new sessions start closed. Home has separate panel state. Reloading resets this memory. On wide screens it sits beside chat; in a narrow workspace it replaces chat until closed, preserving the draft and scroll position.
- Use the adjacent expand icon for full-workspace review below the app header. Expanded mode shows only the restore icon; restore or press Escape outside an editor/popup to return to split view. Comparison, file selection, review comments and chat drafts remain intact. This layout feature is shared by all side-panel plugins; a single panel has no redundant tab header.
- **Uncommitted** shows staged, unstaged and non-ignored untracked changes.
- **Branch** is the default mode. It defaults to local `main` (or `origin/main` if local `main` is absent) and compares its merge-base with HEAD against the working tree. Select another local or remote-tracking branch if needed; no branches are fetched.
- **Commit** defaults to the latest commit and shows only the selected commit against its first parent, excluding uncommitted changes. Search history or use Older/Newer to select another commit.
- Scroll through all unified diffs, or click a filename to jump. Binary files and metadata-only changes show placeholders.
- Use Refresh to reread Git. There is no editing, staging, reverting or automatic polling. Large comparisons fail with an actionable limit message.
- Comparison choices survive panel toggling and project switching during the page lifetime, but not browser reloads.

## Usage and activity reports

- Open the side panel and select **Usage** for token/cost charts or **Activity** for tool calls, failures and message counts.
- Activity offers **Tools** and **Messages**, Today / 7d / 30d / All, and all-project, project or current-session scope. It starts on Tools, 7d and All projects. Search project names in the bounded picker; All projects and Current session stay pinned. Folder paths are not shown.
- Use Refresh to reread recorded history. Current session follows the selected conversation; aggregate scopes include saved subagents and deduplicate copied fork history. Unsaved activity is not guaranteed to appear.
- Hover or keyboard-focus chart buckets for their breakdown; leaving restores totals. Timing charts are not yet available. See [counting rules](../../../plugins/token-usage/docs/activity.md).

## Browser previews

- Open a conversation, toggle the header's side panel, then select **Browser**. Start a mockup/development server and enter its full HTTP(S) URL; press Enter or **Go**.
- Each live session keeps its submitted URL and unsubmitted address during this page lifetime, including panel/tab switches. Page reload or reopening history as a new runtime resets it. There is no automatic preview discovery.
- Use Reload, Open externally or Clear preview. Expand/restore uses the shared panel controls. Clearing/closing the preview does not stop its server.
- Use trusted apps on a different origin from Chat. Embedding restrictions and mixed-content rules still apply; open externally if the frame is blank or blocked. Remote users need a URL reachable from their browser, not the Pi host's loopback address.
- Install Agentation in the preview app to annotate it. Chat's Agentation toggle does not inject it or route its annotations; configure delivery to the appropriate agent separately. See [Browser boundaries](../../../plugins/browser/README.md).

## UI feedback

- Enable **Settings → Preferences → Agentation UI feedback** to show the annotation toolbar. It is off by default and remembered in this browser.
- Annotate the interface, copy the feedback, and paste it into a Pi conversation. No MCP server is required.
- Disable the toggle to remove the toolbar. The preference is not an access-control mechanism; avoid including sensitive information in copied feedback.

## Quick Switcher and local actions

On Home, focus or type in Search to use the inline Quick Switcher; ⌘O and
⌘⇧O focus it there. Activity remains visible below. In a conversation, the
shortcuts open the Quick Switcher dialog. Search names, paths, project
context and branches; results distinguish folders, worktrees, sessions and
available local actions. Empty unscoped search shows recent sessions. Folder and worktree paths are hidden in results but remain searchable.

| Prefix | Restricts results to |
| --- | --- |
| `#` | Folders/projects |
| `%` | Worktrees |
| `@` | Sessions |
| `/` | Local actions |

Click a scope or cycle with Tab/Shift+Tab, use arrows to select and Enter to
activate; Escape dismisses. On Home, Enter in an untouched empty search starts a
new session; invoking the switcher shortcut or navigating results selects instead. Live sessions appear immediately with their current
titles; selecting one focuses it. Saved-only sessions are reopened. A folder or
worktree follows the existing project-opening behavior. A no-match query can be
edited without closing the switcher.

Composer and Quick Switcher share New session, Close Session, Later,
Archive Session, Open folder and Settings actions. Availability follows the current
session and connection; Later and Archive Session are listed but
disabled while the session cannot be parked or archived. Restart is not a
session-menu action; use `/pi-chat restart`. Quick Switcher activates
local actions directly, not arbitrary extension commands or argument completion.

## Skills

Invoke a loaded skill with `/skill:name [task]`. Skill instructions appear as a
collapsed **[skill] name** disclosure; expand it to inspect the source path and
instructions. Any task text appears separately as your message. Agent reads of
`SKILL.md` use the same compact label. Pi's `enableSkillCommands` setting controls
menu discovery, not manually typed invocations.

## Bash commands

Type `!command` to run bash in the session's server-side working directory. Its
output is included in the next model prompt. Use `!!command` to show the result
without including it in model context. Neither form starts an assistant reply;
`!!` is context exclusion, not secrecy or a sandbox. Commands run with the
server user's permissions, not on the browser device.

Bash output is displayed after the command completes, not streamed. Bash-only
sessions are not guaranteed to survive a restart before an assistant response
creates the session file. Bash commands wait until the current model run is idle.

## Steering

Press Enter with ordinary text while Pi is running to steer the ongoing task.
Pi receives it after the current assistant turn and its tool calls, without
aborting the run. Pending messages appear above the composer until Pi consumes
them, and survive browser reconnects/reloads through the native Pi queue.

Shift+Enter still inserts a newline; Escape stops the run. Slash commands and
argument completion remain available during a run: Pi executes extension
commands immediately and queues expanded skill/prompt templates as steering.

`/compact` uses Pi's native behavior: stop the active turn, then compact without
resuming it. `/reload` delegates to the SDK even during a run (unlike the
terminal's UI-level reload restriction). Follow-up queuing is not exposed.

## Command argument completion

After `/command `, Pi Chat shows suggestions from the extension's existing
`getArgumentCompletions(prefix)` callback, including async providers. Use arrows
to navigate, Enter/Tab or the mouse to insert, and Escape to dismiss. Selecting
an argument does not execute the command; press Enter again to submit.

The prefix is the full first-line argument text before the caret. Selecting a
suggestion replaces that prefix with its `value`, preserving text after the
caret. Pi owns filtering and ordering. No Pi Chat-specific extension API is
needed. Native command dialogs, filesystem completion, and general
`addAutocompleteProvider()` hooks are not part of this support.

## Model selection

`/model` opens the existing model popup with an always-visible search field.
**Scoped** shows the models resolved from Pi's `enabledModels` setting; **All
models** shows every model available to this runtime's providers/credentials.
Press **Tab** to toggle scope without losing the search query or search focus.
**Shift+Tab** retains normal focus navigation. Arrow keys and Enter still select;
Cancel/Escape dismiss without changing the model. The scope switch does not edit
Pi's configured shortlist. Scope/query survive minimization, session switches and
reconnection within this browser page. Use `/model`, `/thinking` and `/compact` for
session settings; Settings has no Session section. The footer remains read-only.

## Extension prompts and widgets

Extension questions are server-owned interactions, not chat messages. Rich
questions can show Markdown, code and math. Choice questions with **Continue**
wait for explicit submission; ordinary literal selection menus remain immediate.

Minimize a question to read the conversation, then use Reopen to continue.
Selections/reasoning survive switching sessions and reconnecting within this
page, but not browser refresh. Minimize does not submit, cancel or pause expiry.
While disconnected, questions can be reopened for reading but not
answered. Failed submissions retain the draft for retry. Escape on a minimized
prompt does not answer/cancel it; explicit Stop cancels pending work.

Widgets show ANSI-styled plain text with independent collapse controls, not
Markdown. Collapsing a widget is remembered by its key across sessions and layout
changes in this tab; reopening it clears that preference. Page reload resets all
widgets to expanded. HTTP(S) OSC 8 hyperlinks supplied by extensions open in a new tab;
Markdown link syntax and bare URLs remain literal. Above-composer widgets form
a bottom-aligned grid of at most two cards per row, with a lone last card
spanning the row; docked and below-composer widgets stay stacked.
Colors follow the runtime's Pi output, not browser-side Markdown interpretation.

## Opening local file links

- Local Markdown links open text files in the **Files** sidebar, not an OS application. File reads happen on the session's server, so remote browsers need no local copy.
- Relative paths resolve against the originating session's project. Absolute paths and local `file:` URLs work only inside that project; normalized parent segments must also stay inside. Symlink escapes and nonlocal file-URL hosts are rejected.
- Use `[source](src/main.ts#L42)` for a line or `#L42-L46` for a range. Clicking again scrolls back to the target; opening a whole-file link or selecting from the tree clears highlighting.
- Only UTF-8 text up to 1 MiB is supported. PDFs/images, binary, missing, outside-project files and unavailable lines show errors in Files. Missing viewers or disconnects show temporary notices. There is no default-app fallback.
- Review drafts survive link navigation. Clicking a link sends no model prompt, runs no bash and adds no history entry; it works during model turns. HTTP(S)/mailto links retain normal browser behavior.

## File content previews

Expanded `read` and `write` cards render `.md`/`.markdown` files as Markdown
(with remote images disabled) and highlight common source/config formats using
the filename extension. Unknown formats stay literal text. Edit diffs retain
line numbers and red/green backgrounds with syntax colours on the code lines;
line-by-line highlighting may not capture multiline strings/comments fully.

Arguments, errors, and non-file tool results remain plain text. Highlighting is
loaded on demand and uses the same light/dark palette as Markdown code fences.
