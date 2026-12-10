# Pi workspace

[![Pi Chat workspace, session navigation, Quick Switcher, and light mode](packages/pi-chat/docs/images/showcase/pi-chat-showcase.png)](packages/pi-chat/README.md#screenshots)

- [Pi Chat](packages/pi-chat/README.md): browser application and Pi launcher extension.
- [Pi Server](packages/pi-server/README.md): HTTP/WebSocket hosting and Pi runtime integration.
- [TypeScript SDK](packages/pi-sdk-typescript/README.md): protocol, client transport and synchronized state.
- [Diff viewer plugin](plugins/diff-viewer/README.md): read-only Git comparisons in the optional right side panel.
- [Token usage plugin](plugins/token-usage/README.md): token and cost charts from local Pi sessions in the optional right side panel.
- [File viewer plugin](plugins/file-viewer/README.md): project file tree, source viewing and inline comments beside chat.
- [Browser plugin](plugins/browser/README.md): session-scoped iframe previews beside chat.
- [Folder opening plugin](plugins/folder-opening/README.md): isolated contract, browser UI and host logic.

## Development

```sh
npm ci --ignore-scripts
npm run dev
```

- `npm run build` builds SDK → shared review library → plugins → Server → Chat; `npm start` starts Chat.
- `npm test` runs Chat tests; `npm run test:packages` runs SDK/plugin/Server tests.
- [Development](docs/development.md), [architecture](docs/architecture.md) and [workspace layout](docs/monorepo.md).
