# Attachments composer

- Revision: 3. Review status: approved for implementation.
- Approval evidence: user explicitly said “approved. implement” after reviewing revision 3 (thumbnail-only attachments, no image count).
- Goal: attach screenshots without Finder using clipboard paste, composer drop or a picker.
- Preserve existing composer/transcript layout, session navigation, text paste and Enter/Shift+Enter behavior. Shell/slash/steering policies remain undecided for production; this mockup does not remove them.
- Add a paperclip action, thumbnail-only attachments above text, upload/error/retry states, and a send action. Attachment-only submission is allowed.
- Revision 2 follows user feedback: remove visible filenames and Ready labels. Keep filenames in image alt/title and accessible action names. Use an overlaid spinner while uploading and a retry icon on failure; removal stays visible.
- Revision 3 follows user feedback: thumbnails are the sole attachment summary; remove the redundant image count beside the paperclip.
- Responsive: hide illustrative navigation below 760px; wrap cards within the composer. Drag target is the composer, not the whole page.
- Review states: `?state=empty`, `?state=ready` (default), `?state=uploading`, `?state=error`. Uploading resolves after 1.6 seconds; retry simulates success.
- Real local image selection/paste/drop and object-URL previews; PNG/JPEG/WebP, illustrative 5 MB limit. No uploads, backend, durable drafts or real messages. Sent messages remain local to the page.
- Agentation: bottom-right toolbar; select elements, annotate, copy the Markdown batch into chat. No endpoint configured.
- Production acceptance must also cover session/draft isolation, unknown delivery, reconnect, history retention, and explicit command/steering behavior. Visual approval is not approval to remove existing journeys.
