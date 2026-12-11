import { Button, Group, Modal, Text } from "@mantine/core";
export function TerminalConfirmation({ opened, action, connected, onClose, onConfirm, onExited }: {
  opened: boolean; action: "stop" | "restart"; connected: boolean;
  onClose(): void; onConfirm(): void; onExited(): void;
}) {
  const stop = action === "stop";
  return <Modal returnFocus={false} onExitTransitionEnd={onExited} opened={opened} onClose={onClose} title={stop ? "Stop terminal?" : "Restart terminal?"} withCloseButton={false} centered size="xs">
    {stop && <Text size="sm" c="dimmed" mb="md">This ends the shell and all processes started in it. Unsaved editor changes will be lost.</Text>}
    <Group justify="flex-end" gap="xs">
      <Button variant="subtle" color="gray" onClick={onClose}>Cancel</Button>
      <Button color="red" disabled={!connected} onClick={onConfirm}>{stop ? "Stop terminal" : "Restart terminal"}</Button>
    </Group>
  </Modal>;
}
