# Protocol integration boundary

Pi Chat consumes **wire version 2 only** through `PiClient` and
`@manuelselch/pi-sdk/protocol`. Package versions and wire versions are different.
The [TypeScript SDK](../packages/pi-sdk-typescript/README.md) owns the
Zod schemas, domain models, generated JSON Schemas and fixtures. Its public
`/protocol/schema/v2/` and `/protocol/fixtures/v2/` artifacts describe exact
payloads. This page explains Chat's integration, not a duplicate wire schema.
Use the [workspace guide](monorepo.md) and root lockfile for the
contract built from this checkout.

## Ownership and connection

- The server owns execution, saved history, runtime inventory, authoritative
  prompts and catalogue. The SDK owns transport, request correlation, operation
  outcomes, immutable projections, sequence recovery and reconnect.
- The browser supplies an explicit endpoint and WebSocket implementation.
  Navigation, active selection, composer drafts, Later and theme appearance
  persistence are application-owned; there is no focus/tab-selection message.
- `/ws` carries JSON text messages. `server.initialize` is the first request and
  readiness barrier. Apply its complete result before submitting operations.
  Inventory, snapshots, selected capabilities and server/connection identity are
  initialized together. Catalogue revision zero can be a cold-start placeholder;
  later discovery arrives through a catalogue update.
- Multiple initialized clients may connect simultaneously. Server events are
  published to each ready client; each browser retains its own navigation and drafts.
- Origin validation still applies behind a proxy. The server and SDK do not add
  authentication/OAuth; protect the backend as described in
  [configuration](../packages/pi-chat/docs/configuration.md#private-network-access).

## Identity and response meaning

`serverInstanceId` identifies a server process. `connectionId` identifies an
initialized connection. Opaque `sessionId` identifies a runtime incarnation;
`sessionPath` identifies saved server-local history. Closing/reopening or runtime
replacement can change the runtime ID. Same-runtime reconnect and in-place
resource reload retain it. Stale IDs must not be retargeted to another runtime.

- Chat compares server-supplied `sessionPath` values exactly when joining history
  and runtimes, reconciling Later, archiving and restoring drafts.
- Filesystem canonicalization belongs to the server; the browser never lowercases
  paths or infers server filesystem case rules. Case-distinct paths remain separate.
- No additional saved-history identity field or path migration is introduced;
  stored Later entries and drafts retain their original paths.

Common typed operations used by Chat:

| SDK operation | Wire method | A successful response means |
|---|---|---|
| `createSession`, `openSession` | `session.create`, `session.open` | Runtime loaded/created; summary, snapshot and required concrete theme supplied |
| `closeSession` | `session.close` | Runtime teardown completed; saved history not deleted |
| `prompt` | `message.send` | Submission admitted, not assistant/model completion |
| `abort` | `run.abort` | Stop admitted, or completed no-op when idle; not runtime closure |
| `compactSession`, `reloadSession` | `session.compact`, `session.reload` | Asynchronous Pi work admitted |
| `respondToPrompt` | `prompt.answer` | Answer submission completed, with kind/options validated server-side |
| `selectModel`, `setThinkingLevel` | `model.select`, `thinking.level` | Structured settings change completed |
| `completeCommandArguments` | `command.complete` | Session-bound suggestions returned; command not executed |
| Folder-picker plugin client | `plugin.call` with `folderOpeningContract.browse` | Server-local directory listing returned |
| Chat file-link action | `plugin.call` with `fileViewerContract.read` | Bounded UTF-8 text snapshot and canonical project-relative path; browser selects Files and optional line range |
| `archiveSession` | `session.archive` | Saved-history metadata changed; persistence uncertainty must remain visible |
| `removeProject` | `project.remove` | Catalogue membership changed, not filesystem deletion |
| `restartServer` | `server.restart` | Restart attempt admitted, not healthy-successor confirmation |
| `plugin(contract)` methods | `plugin.call` | Allowlisted server plugin handler completed and returned validated JSON; no Pi session or operation event |

`directory.browse` and `file.open` and their SDK convenience methods are removed; plugin RPC is the sole feature invocation path. Omitting a provider removes that capability; activation and RPC exposure are separate opt-ins.

The generic typed `request` API also exposes inventory/catalogue/snapshot queries
and liveness checks. Optional methods require capabilities selected during
initialization. The SDK rejects unselected operations rather than inventing a
fallback.

Long-operation admission returns an `operationId`; subsequent
`operation.finished` reports settlement. Steering submission settlement is not
queue consumption or completion of the ongoing run. Errors remain structured
SDK/server errors; a command rejection must not falsely settle other active work.

## Hidden prompt context

- `prompt(sessionId, text, references, hiddenContext)` can add model-only text to an ordinary prompt in an idle session. The server appends a native Pi custom message with display off before starting the visible prompt. The context is saved in Pi history, but omitted from Chat events and snapshots.
- Context cannot accompany shell/slash commands or an empty prompt. A later prompt failure can leave the hidden entry in history; admission is not an atomic history write.

## Image attachments

- `prompt(sessionId, text, references)` adds up to four opaque `{ provider, id }` attachment references. Empty text is valid only with attachments; paths are not references. Image submissions require an embedding resolver.
- User messages may include `images: [{ index, mimeType }]`, including image-only turns. Snapshots/events do not repeat base64 bytes; the [attachments plugin](../plugins/attachments/README.md) reads native Pi content through allowlisted RPC for transcript previews.
- Upload completion is not message delivery. Chat retains attachments until admission plus the matching user-message echo; uncertain outcomes are never replayed automatically. Pi-normalized image hints are recognized during confirmation.

## Recovery, cancellation and uncertainty

Session events have per-runtime sequences; snapshots carry `throughSequence`.
Inventory, catalogue and optional presentation updates use independent revisions.
The SDK ignores stale data, heals bounded gaps with snapshots and reconnects if
recovery fails. Initialization replaces authoritative connection state, not
browser navigation policy. Snapshots reflect Pi context, including compaction.
Finalized messages use stable IDs; incomplete stream-prefix recovery is not
promised after reconnect.

SDK failures distinguish server rejection, local `notSent` and handed-off
`unknown` outcomes. Timeout, cancellation after sending, disconnect or disposal
can mean the server still executed. Do not automatically replay mutations or
claim rollback. Reconcile state or let the user explicitly decide.
`stop()`/`dispose()` cancel local waits and detach transport, not server runtimes.
There is no offline mutation queue, replay journal or implicit heartbeat.

Open/create theme metadata is required. Snapshot, reload and initialization do
not provide replacement palettes. The SDK retains eligible same-server runtime
cache entries across reconnect, and clears them on runtime removal/replacement
or server-instance changes. Pi Chat's application theme is independent
of this cache; see [themes](../packages/pi-chat/docs/configuration.md#pi-themes).

## Verification ownership

Chat's [contract integration checks](../packages/pi-chat/src/shared/__test__/sdk-contract.test.ts)
and [application drivers](../packages/pi-chat/docs/integration-tests/DRIVERS.md) exercise the installed
public SDK/server boundary. Protocol generation, malformed-wire fixtures and
server-internal lifecycle tests belong to their owning repositories. Swift owns
its separate imported artifacts and real-server compatibility suite. A passing
Chat scenario does not establish full cross-language or native UI parity.
