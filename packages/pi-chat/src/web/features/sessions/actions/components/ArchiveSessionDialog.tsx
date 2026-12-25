import { Button, Checkbox, Group, Modal, Stack } from "@mantine/core";
import { useComposerFocusReturn } from "../../../../hooks/composer-focus.js";

interface ArchiveSessionDialogProps {
  optionLabel?: string;
  checked: boolean;
  onCheckedChange(checked: boolean): void;
  onClose(): void;
  onArchive(): void;
}

export function ArchiveSessionDialog({ optionLabel, checked, onCheckedChange, onClose, onArchive }: ArchiveSessionDialogProps) {
  const focusReturn = useComposerFocusReturn(Boolean(optionLabel));
  return <Modal {...focusReturn} opened={Boolean(optionLabel)} onClose={onClose} title="Archive Session" centered size="sm" zIndex={400}>
    <Stack gap="lg">
      <Checkbox label={optionLabel} checked={checked} onChange={event => onCheckedChange(event.currentTarget.checked)} />
      <Group justify="flex-end" gap="xs">
        <Button data-autofocus variant="default" onClick={onClose}>Cancel</Button>
        <Button onClick={onArchive}>Archive</Button>
      </Group>
    </Stack>
  </Modal>;
}
