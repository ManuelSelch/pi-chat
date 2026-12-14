import { ActionIcon } from "@mantine/core";
import { IconPlayerStop, IconReload } from "@tabler/icons-react";
export function TerminalToolbar({ disabled, onRestart, onStop }: { disabled: boolean; onRestart(): void; onStop(): void }) {
  return <>
    <ActionIcon size={28} variant="subtle" color="gray" aria-label="Restart terminal" disabled={disabled} onClick={onRestart}><IconReload size={15}/></ActionIcon>
    <ActionIcon size={28} variant="subtle" color="gray" aria-label="Stop terminal" disabled={disabled} onClick={onStop}><IconPlayerStop size={15}/></ActionIcon>
  </>;
}
