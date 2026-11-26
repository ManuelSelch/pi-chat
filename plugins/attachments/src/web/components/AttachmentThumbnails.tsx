import { ActionIcon, Box, Group, Loader, Paper, Text, Tooltip } from "@mantine/core";
import { IconRefresh, IconX } from "@tabler/icons-react";
import type { AttachmentDraft } from "../stores/attachment-drafts.js";

export function AttachmentThumbnails({ draft, disabled, remove, retry }: { draft: AttachmentDraft; disabled: boolean; remove(id: string): void; retry(id: string): void }) {
  if (!draft.items.length && !draft.error) return null;
  return <Box px={7} pt={6} pb={2}>
    <Group gap={10}>{draft.items.map((item, index) => <Paper key={item.id} withBorder radius="md" style={{ position: "relative", width: 80, borderColor: item.status === "error" ? "var(--mantine-color-red-6)" : undefined }}>
      <Box style={{ position: "relative", width: 78, height: 64, borderRadius: 11, overflow: "hidden" }}>
        <img src={item.url} alt={item.file.name || "Attached screenshot"} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        {item.status !== "ready" && <Box style={{ position: "absolute", inset: 0, background: "#161719aa", display: "grid", placeItems: "center" }}>
          {item.status === "uploading" ? <Loader size="xs" role="status" aria-label="Uploading image" /> : <Tooltip label={item.error ?? "Upload failed. Retry."} multiline maw={280}><ActionIcon color="red" aria-label={`Retry image ${index + 1}`} disabled={disabled} onClick={() => retry(item.id)}><IconRefresh size={17} /></ActionIcon></Tooltip>}
        </Box>}
      </Box>
      <ActionIcon size="xs" variant="filled" color="gray" disabled={disabled} style={{ position: "absolute", right: -5, top: -5 }} aria-label={`Remove image ${index + 1}`} onClick={() => remove(item.id)}><IconX size={12} /></ActionIcon>
    </Paper>)}</Group>
    {draft.error && <Text size="xs" c="red" mt={6} role="alert">{draft.error}</Text>}
  </Box>;
}
