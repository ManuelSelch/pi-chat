import { ActionIcon, Text, VisuallyHidden } from "@mantine/core";
import { useClipboard } from "@mantine/hooks";
import { IconCheck, IconCopy } from "@tabler/icons-react";

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function suggestedWorktreeName(ticketId: string, title: string) {
  return [slug(ticketId), slug(title)].filter(Boolean).join("-").slice(0, 200).replace(/-$/, "");
}

export function CopyWorktreeName({ ticketId, title }: { ticketId: string; title: string }) {
  const { copied, copy, error, reset } = useClipboard();
  const name = suggestedWorktreeName(ticketId, title);

  return <>
    <ActionIcon aria-label="Copy suggested worktree name" variant="subtle" color="gray" size={28} onClick={() => { reset(); copy(name); }}>
      {copied ? <IconCheck size={15} aria-hidden="true"/> : <IconCopy size={15} aria-hidden="true"/>}
    </ActionIcon>
    <VisuallyHidden role="status">{copied ? "Worktree name copied" : ""}</VisuallyHidden>
    {error && <Text role="alert" size="xs" c="dimmed">Couldn’t copy</Text>}
  </>;
}
