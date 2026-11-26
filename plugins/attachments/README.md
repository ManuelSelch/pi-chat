# Attachments plugin

- Isolated contract, browser composer UI and host staging store; no Chat or Server implementation imports.
- Browser: register `attachmentsPlugin` from this package. `useComposer` contributes the picker, thumbnail-only previews and file acquisition; `MessageImages` loads sent image bytes on demand.
- Host: call `createAttachmentsPlugin(services, store?)`, register its `plugin`, allowlist `attachmentsContract`, and inject its `resolve` into Server's `resolveAttachments` option.
- Server services supply stable session keys and reads from Pi-owned message history. Upload references never authorize arbitrary filesystem paths.

## Limits and lifetime

- PNG/JPEG/WebP; up to four images, 5 MiB each and 8 MiB combined. Header/MIME/dimension checks precede Photon decoding; maximum 16,384 pixels per axis and 40 million pixels.
- Base64 JSON uses existing typed WebSocket RPC; no new HTTP endpoint or socket. Staging uses random IDs under `~/.pi/agent/attachments/uploads`, hashed session scopes, private directories/files and a 16-upload session quota.
- Staging expires after 24 hours. Startup sweeps all scopes; uploads sweep their scope. Expired references are rejected even before a sweep. Concurrent uploads serialize quota checks.
- Browser previews use object URLs. Drafts survive view/session changes during the page lifetime, not browser reload. A generic draft-presence hook prevents closing an otherwise empty runtime from making its unsent images unreachable. Late upload results cannot resurrect removed images or move into another session.
- Drafts clear only after admission plus a matching user-message echo; failures/disconnects/timeouts retain them without automatic replay. Image steering may remain unconfirmed until Pi consumes the queue. Input-rewriting extensions may prevent echo matching; check history before resending.
- Sent image bytes live in native Pi user messages, not a second transcript store. Confirmed staging is deleted; preview reads still work after server restart/history reopen. Pi may normalize images for the chosen model.
- Shell/slash commands cannot be combined with images. Unsupported models reject image submissions without clearing the draft. Existing text commands remain unchanged.
- Omit the browser plugin to remove attachment controls; omit host registration/allowlisting/resolver to remove uploads or submission. Plugins are trusted application code, not sandboxed or independently authenticated.

## Verification

- [Store tests](src/host/__tests__/upload-store.test.ts): scope, validation, quotas, expiry and deletion.
- [Draft tests](src/web/__tests__/attachment-drafts.test.ts): original-session completion, removal races, retry and URL cleanup.
- [Browser scenarios](../../packages/pi-chat/testing/e2e/attachments.spec.ts) and [image-only/model rejection](../../packages/pi-chat/testing/e2e/attachment-only.spec.ts): real Pi adapter, scripted provider, picker/paste/drop, session isolation, delivery and reopened history. Clipboard/drop events are synthetic; macOS screenshot capture itself is manual.
