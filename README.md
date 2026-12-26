# Pi Make

Build, test, and review with Pi.

[![Pi Make workspace with an active session, linked source code, and an inline review draft](packages/pi-make/docs/images/showcase/workspace.png)](packages/pi-make/docs/images/showcase/workspace.png)

- [Pi Make](packages/pi-make/README.md): browser application and Pi launcher extension.
- [Pi Server](packages/pi-server/README.md): HTTP/WebSocket hosting and Pi runtime integration.
- [TypeScript SDK](packages/pi-sdk-typescript/README.md): protocol, client transport and synchronized state.
- [Diff viewer plugin](plugins/diff-viewer/README.md): read-only Git comparisons in the optional right side panel.
- [Token usage plugin](plugins/token-usage/README.md): token and cost charts from local Pi sessions in the optional right side panel.
- [File viewer plugin](plugins/file-viewer/README.md): project file tree, source viewing and inline comments beside chat.
- [Browser plugin](plugins/browser/README.md): session-scoped iframe previews beside chat.
- [Terminal plugin](plugins/terminal/README.md): optional real session shells, services and nano beside chat.
- [Folder opening plugin](plugins/folder-opening/README.md): isolated contract, browser UI and host logic.
- [Saved Servers plugin](plugins/saved-servers/README.md): switch between named Pi Make hosts from Quick Open.

## Home and session inbox

- Open a session from **Ready**, or set it aside in **Later** and resume it when you’re ready.

[![Pi Make Home showing the project sidebar and the Ready and Later session groups](packages/pi-make/docs/images/showcase/home.png)](packages/pi-make/docs/images/showcase/home.png)

## Files, changes, and inline review

- Browse source and Git changes from the shared file explorer. Leave inline comments and send them to Pi together with their code context.

[![Changes tab showing the file explorer, a Git diff against main, and a saved inline comment](packages/pi-make/docs/images/showcase/changes.png)](packages/pi-make/docs/images/showcase/changes.png)

## Worktrees

- Start from **Home → +**. Choose a repository and base branch, then create a worktree and open a fresh session in it.

<img src="packages/pi-make/docs/images/showcase/worktrees.png" alt="New worktree dialog with a repository, new branch, and base branch selected" width="440">

## Managed Apps

- Save a launch command once per repository. Open its named tab to start or reuse the app in the current worktree without asking Pi.

![Dashboard tab in a linked worktree showing a successful interactive health check beside the chat](packages/pi-make/docs/images/showcase/managed-app.png)

## Native prompts

- Answer rich extension questions, or minimize them while inspecting your work.

<img src="packages/pi-make/docs/images/showcase/native-prompt.png" alt="Native Markdown question with one answer selected and a minimize control" width="600">

## Development

```sh
npm ci --ignore-scripts
npm run dev
```

- `npm run build` builds SDK → shared review library → plugins → Server → Chat; `npm start` starts Chat.
- `npm test` runs Chat tests; `npm run test:packages` runs SDK/plugin/Server tests.
- [Development](docs/development.md), [architecture](docs/architecture.md) and [workspace layout](docs/monorepo.md).
