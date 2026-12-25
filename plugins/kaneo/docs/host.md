# Kaneo host

## Connection

- For the desktop-managed server, use [Settings → Plugins → Configure Kaneo](../../../packages/pi-make/docs/desktop-plugin-settings.md), then reload Kaneo. The desktop settings pair takes precedence over inherited Kaneo environment variables. A non-desktop server uses the following variables.
- Set `KANEO_API_URL` to an HTTP(S) origin or deployment base path, optionally ending in `/api`; trailing slashes are removed and `/api` is appended once. Use HTTPS except for local test services.
- Set `KANEO_API_KEY` on the server. Requests use `Authorization: Bearer …`; redirects are rejected, including same-origin redirects. URL userinfo, query strings, fragments and non-HTTP(S) protocols are rejected.
- `createKaneoPlugin(services, options?)` accepts structural `getSession(sessionId): Promise<{ projectPath: string }>` services. Test/embed options are `apiUrl`, `apiKey`, `storageFile`, `fetch`; omitted connection values use only the two Kaneo environment variables.
- Each request, including body reads, has a 15-second timeout. Failures return classified, sanitized errors without upstream response bodies, URLs, credentials or exception messages. There is no polling or automatic retry.
- An upstream HTTP 429 pauses new upstream calls for this host adapter. It honors `Retry-After` seconds or an HTTP date, with a 30-second fallback for missing or invalid values. The plugin does not schedule another request.
- Missing/invalid connection configuration is checked on RPC use, not host construction. Authentication/service/network failures preserve saved mapping IDs for explicit Retry.

## Repository mapping

- Resolve session cwd through services; run `git rev-parse --path-format=absolute --git-common-dir`, then canonicalize with `realpath`. Non-Git/inaccessible sessions return `not-git`.
- Default storage is `~/.pi/pi-chat/plugins/kaneo/mappings.json`, outside the checkout. The key is the JSON tuple `[normalized instance API URL, canonical Git common directory]`; values contain only `workspaceId` and `projectId`.
- Linked worktrees share identity; unrelated repositories and instances do not. Repository moves are outside scope.
- Workspace/project lists plus project detail validate membership before persistence. Display names are resolved upstream and cached briefly, never saved. Per-host request-admission revisions reject superseded saves before writing, so delayed validation cannot overwrite a newer selection for the same repository.
- In-process writers sharing a storage filename serialize read-modify-write operations. A private temporary file is atomically renamed over the destination; failures do not replace the previous data. Corrupt storage is not silently discarded. Multiple independent server processes writing the same file are not supported.

## RPC and adapter

- [Shared contract](../src/contract.ts): `context`, `workspaces`, `projects`, `save-mapping`, `tasks`, `detail`, `change-status`; each result is `{ ok: true, value }` or `{ ok: false, error: { code, message } }`.
- [Host orchestration](../src/host/host.ts) owns identity, mapping resolution and task presentation; [API adapter](../src/host/api.ts) owns transport/response validation; [storage](../src/host/storage.ts) owns serialized persistence. No plugin feature state is placed in core.
- The host shares duplicate in-flight reads. Successful project metadata and workspace member lists are reused for up to 60 seconds, and board snapshots for up to 15 seconds. Manual Refresh bypasses completed metadata and board caches; mapping saves revalidate the selection. Failures are not cached as data.
- Board reads exhaust `page` through `totalPages` and each task page's `relatedPage` through `relatedTotalPages`, collecting column metadata and deduplicating task IDs before presentation. Repeated/malformed pagination fails instead of returning partial success.
- For a nonempty board, one `GET /api/task-relation/project/{projectId}` read adds parent IDs to the cached snapshot. Only subtask links between visible tasks contribute to nesting. Unavailable parents leave their subtasks at the top level; multiple parents and cycles are reduced to a stable, acyclic hierarchy.
- Current official default column slugs are `to-do`, `in-progress`, `in-review`, `done`; the explicitly requested `todo` spelling is also mapped. Supported groups are Todo, In progress, In review, Backlog (`backlog` or virtual `planned`) and Done (columns marked `isFinal`). Archived tasks are excluded. Unknown nonfinal statuses return `incompatible-api`, never silent omission.
- Tickets are uppercase project slug plus task number. Detail fetches the task fresh and checks its project and board status before reading description/activity. It reuses a recent board only if the task is visible there with the same status, and otherwise rechecks the board. Deferred descriptions exhaust versioned offset pages; changed versions or nonadvancing offsets fail explicitly.
- `change-status` verifies the mapped project, task membership, expected current slug and supported destination before sending only `{ status }` via `PUT /api/task/status/{id}` (requires Kaneo task-update permission). It validates the receipt and invalidates the board snapshot after attempted writes, even when confirmation fails. Same-task writes are serialized by rejecting overlapping requests in this host. Kaneo does not expose a conditional write; changes made externally between validation and the write can still race.
- Only `type: comment` activity is exposed. Authors use imported external names, then workspace-member names, then `Unknown author`. Member lists are fetched only if a comment needs a member name.

## Evidence and integration limits

- API research: [current public OpenAPI](https://cloud.kaneo.app/api/openapi), [official board controller](https://github.com/usekaneo/kaneo/blob/91e5d74fee1be5693c86c91e1328d32a2369b928/apps/api/src/task/controllers/get-tasks.ts), [default columns](https://github.com/usekaneo/kaneo/blob/91e5d74fee1be5693c86c91e1328d32a2369b928/apps/api/src/project/controllers/insert-project.ts).
- Host tests use isolated temporary Git repositories/storage, fake HTTP responses and an actual local redirect server. They do not prove compatibility with an authenticated deployed Kaneo instance.
- Wire method names follow the existing SDK's kebab-case identifier contract; saving a repository association uses `save-mapping`. No SDK exception or legacy alias is introduced.
- [Browser state and rendering](../src/web/README.md) remain inside this package. The generated catalog discovers host/web entries from package metadata; credentials and upstream HTTP never enter browser code.
