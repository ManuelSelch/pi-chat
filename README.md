# Pi Make

Build, test, and review with Pi.

[![Pi Make workspace, session navigation, Quick Switcher, and light mode](packages/pi-chat/docs/images/showcase/pi-chat-showcase.png)](packages/pi-chat/docs/images/showcase/pi-chat-showcase.png)

- [Pi Make](packages/pi-chat/README.md): browser application and Pi launcher extension.
- [Pi Server](packages/pi-server/README.md): HTTP/WebSocket hosting and Pi runtime integration.
- [TypeScript SDK](packages/pi-sdk-typescript/README.md): protocol, client transport and synchronized state.
- [Diff viewer plugin](plugins/diff-viewer/README.md): read-only Git comparisons in the optional right side panel.
- [Token usage plugin](plugins/token-usage/README.md): token and cost charts from local Pi sessions in the optional right side panel.
- [File viewer plugin](plugins/file-viewer/README.md): project file tree, source viewing and inline comments beside chat.
- [Browser plugin](plugins/browser/README.md): session-scoped iframe previews beside chat.
- [Terminal plugin](plugins/terminal/README.md): optional real session shells, services and nano beside chat.
- [Folder opening plugin](plugins/folder-opening/README.md): isolated contract, browser UI and host logic.

## Files and inline comments

- Browse source files and review code beside the conversation.

![File viewer with an inline review comment](packages/pi-chat/docs/images/showcase/files.png)

## Git diffs and review comments

- Inspect Git changes and send contextual review comments to Pi.

![Git diff viewer with a saved review comment](packages/pi-chat/docs/images/showcase/changes.png)

## Browser preview

- Interact with your app in a session-scoped browser panel without leaving chat.

![Interactive app preview beside the conversation](packages/pi-chat/docs/images/showcase/browser.png)

## Native prompts

- Answer rich extension questions, or minimize them while inspecting your work.

![Native question with Markdown and selectable answers](packages/pi-chat/docs/images/showcase/native-prompt.png)

## Development

```sh
npm ci --ignore-scripts
npm run dev
```

- `npm run build` builds SDK → shared review library → plugins → Server → Chat; `npm start` starts Chat.
- `npm test` runs Chat tests; `npm run test:packages` runs SDK/plugin/Server tests.
- [Development](docs/development.md), [architecture](docs/architecture.md) and [workspace layout](docs/monorepo.md).
