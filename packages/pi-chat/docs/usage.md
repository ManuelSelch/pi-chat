# Using Pi Chat

## Sessions

- **Home** shows session activity. Use **Actions → New session** to start a chat, or **Open folder…** to start in another server folder. The [macOS app](desktop.md) uses the system picker for its managed local server.
- Use the **Quick Switcher** to search projects, worktrees, and conversations. An empty transcript is ready for your first message in the composer.
- Use **Sessions** to browse conversations. **Later** parks a saved chat; **Archive** hides it without deleting its transcript.
- Open **Settings** from the gear or action menu to change preferences and manage plugins.

## Chat and commands

- **Enter** sends; **Shift+Enter** adds a newline. Send a message during a run to steer it, or press **Esc** to stop it.
- Type `/` for Pi commands. Try `/model`, `/thinking`, `/compact`, or `/skill:name [task]`.
- Paste or drop an image into the composer, or use the paperclip. Select a model that supports images.
- `!command` runs Bash in the session’s server-side directory and shares the output with Pi. `!!command` keeps the output out of model context; it is not a sandbox.

## Shortcuts

| Shortcut | Opens |
| --- | --- |
| `⌘⇧O` / `Ctrl+Shift+O` | Quick Switcher |
| `⌘K` / `Ctrl+K` | Actions and slash commands |
| `⌘B` / `Ctrl+B` | Desktop Sessions sidebar |

## Worktree handoffs

- **Start fresh:** Click **+** on Home or choose **New worktree** in Quick Switcher. Pick from known Git repositories, enter a branch name, and choose **Create & open**. The default base is shown; searching for another base includes local and locally known remote branches without fetching.
- **Start from a Kaneo task:** In a mapped repository, open **Tasks**, select a task, then choose **Start work**. Pi Chat suggests a branch name, links the checkout to the task, and opens an editable draft with the task context. Nothing is sent and the task status stays unchanged. Use **Open worktree** when returning to the task.

- **Continue a feature:** Ask the agent to create a worktree and move this chat there. Confirm the destination; the conversation follows when the turn ends.
- **Review a PR:** Ask the agent to check out the PR in a worktree and start a separate session with your review prompt or slash command. Confirm the checkout and first input. Find the running review in **Sessions**.
- Handoffs require the **Worktrees** plugin and a linked checkout of the same repository. If you just enabled the plugin, reopen or reload the session. Only approve checkouts and commands you trust.

## Side panel

- **Changes:** Review uncommitted changes, a branch diff, or a commit.
- **Previews:** Ask Pi to start a named preview, or choose **+ → Open URL…** for a server that’s already running. **×** hides the tab without stopping it. Hiding the last active preview closes the sidebar; toggle it open and use **+** to reopen the preview. **⋯ → Stop preview** stops an agent-managed server.
- **Project Widgets:** A [configured Managed App](../../../plugins/browser/docs/project-widgets.md) appears as a named tab. Click it to start or reuse its app in the current Git worktree. The tab shows the app directly, without a URL bar.
- **Usage** and **Activity** show tokens, costs, and tool activity when enabled.

### Opening local file links

- Click a project file link to open it in **Files**. Use `#L42` or `#L42-L46` to jump to lines.
- To ask Pi to open a file beside chat, enable **Settings → Agent access → Files → Open**, then ask “Open README.md at line 10.” Leave **See** off unless you want Pi to read selected Files text. [Files access details](../../../plugins/file-viewer/README.md#agent-access).

### Extension prompts and widgets

- Use **Minimize** to read the chat without dismissing a question, then **Reopen** to answer it. Widgets can be collapsed separately.

For setup and troubleshooting, see [Configuration](configuration.md).
