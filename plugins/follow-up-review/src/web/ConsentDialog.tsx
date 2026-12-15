import { Accordion, Button, Group, Modal, Stack, Text } from "@mantine/core";
import type { Preview } from "../contract.js";

interface Props {
  preview: Preview | null; busy: boolean; connected: boolean; error: string;
  onApprove: () => void; onCancel: () => void; onExit: () => void;
}

export function ConsentDialog({ preview, busy, connected, error, onApprove, onCancel, onExit }: Props) {
  const batch = preview?.batch;
  const local = batch?.cases.length ?? 0;
  const excerpts = batch?.cases.reduce((count, item) => count + item.jevPacket.length, 0) ?? 0;
  return <Modal opened={!!batch} onClose={onCancel} title="Approve the review batch" centered size="lg"
    returnFocus={false} onExitTransitionEnd={onExit}
    closeOnClickOutside={!busy} closeOnEscape={!busy} withCloseButton={!busy}>
    {batch && <Stack gap="sm">
      <Text size="sm">{local} of {batch.eligible} follow-ups from <strong>{batch.worktree}</strong> are in this batch.</Text>
      <Stack gap={3}>
        <Text fw={600} size="sm">Jev via {batch.provider === "openrouter" ? "OpenRouter" : "TypeSafe"}</Text>
        <Text size="sm" c="dimmed">{excerpts} bounded excerpts, in {local} packets.</Text>
      </Stack>
      <Stack gap={3}>
        <Text fw={600} size="sm">{batch.model} via OpenRouter</Text>
        <Text size="sm" c="dimmed">Up to {Math.min(local, 5)} Jev-ranked replies, with supporting excerpts and a later response when available.</Text>
      </Stack>
      <Accordion variant="separated">
        <Accordion.Item value="excerpts">
          <Accordion.Control>Preview outgoing excerpts</Accordion.Control>
          <Accordion.Panel>
            <Stack gap="md" mah={300} style={{ overflowY: "auto" }}>
              {batch.cases.map((item, index) => <Stack key={item.id} gap={3}>
                <Text fw={600} size="sm">Packet {index + 1}</Text>
                <Text size="xs" c="dimmed">Jev</Text>
                {item.jevPacket.map((row, i) => <Text key={i} size="xs">{row.role}: {row.text}</Text>)}
                <Text size="xs" c="dimmed">Explanation model, if shortlisted</Text>
                {item.evidence.map((row, i) => <Text key={i} size="xs">{row.kind}: {row.quote}</Text>)}
              </Stack>)}
            </Stack>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
      <Text size="xs" c="dimmed">Excerpts are unredacted. No full sessions or source file links are uploaded as metadata.</Text>
      {error && <Text size="sm" c="red" role="alert">{error}</Text>}
      <Group justify="flex-end">
        <Button size="sm" variant="default" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button size="sm" loading={busy} disabled={!connected} onClick={onApprove}>Approve & generate drafts</Button>
      </Group>
    </Stack>}
  </Modal>;
}
