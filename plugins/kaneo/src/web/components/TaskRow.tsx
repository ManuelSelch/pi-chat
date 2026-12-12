import { ActionIcon, Text, UnstyledButton } from "@mantine/core";
import { IconArrowDown, IconCheck } from "@tabler/icons-react";
import type { KaneoStatusOption, KaneoTask } from "../../contract.js";

export function TaskRow({ task, next, busy, saving, error, onSelect, onChangeStatus }: {
  task: KaneoTask;
  next?: KaneoStatusOption;
  busy: boolean;
  saving: boolean;
  error?: string;
  onSelect(): void;
  onChangeStatus(statusId: string): void;
}) {
  return <div>
    <div className="flex items-center gap-1 pr-2">
      <UnstyledButton aria-label={`${task.ticketId} ${task.title}`} onClick={onSelect} disabled={saving} className="block min-w-0 flex-1 pl-8! pr-2! py-2! text-left hover:bg-[var(--mantine-color-default-hover)]!">
        <Text size="10px" c="dimmed" mb={2}>{task.ticketId}</Text><Text size="xs" className="break-words">{task.title}</Text>
      </UnstyledButton>
      {next && <ActionIcon size={28} variant="subtle" color={next.status === "Done" ? "green" : "gray"}
        aria-label={`Move ${task.ticketId} to ${next.status}`} loading={saving} disabled={busy} onClick={() => onChangeStatus(next.statusId)}>
        {next.status === "Done" ? <IconCheck size={16} aria-hidden="true"/> : <IconArrowDown size={16} aria-hidden="true"/>}
      </ActionIcon>}
    </div>
    {error && <Text role="alert" size="xs" c="red" className="px-8 pb-2">{error}</Text>}
  </div>;
}
