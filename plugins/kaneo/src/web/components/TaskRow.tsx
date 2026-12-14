import { ActionIcon, Text, UnstyledButton } from "@mantine/core";
import { IconArrowDown, IconCheck } from "@tabler/icons-react";
import type { KaneoStatusOption, KaneoTask } from "../../contract.js";

export function TaskRow({ task, nested, contextOnly, next, busy, saving, error, onSelect, onChangeStatus }: {
  task: KaneoTask;
  nested: boolean;
  contextOnly: boolean;
  next?: KaneoStatusOption;
  busy: boolean;
  saving: boolean;
  error?: string;
  onSelect(): void;
  onChangeStatus(statusId: string): void;
}) {
  return <div>
    <div className="flex items-center gap-1 pr-2">
      <UnstyledButton aria-label={`${task.ticketId} ${task.title}${contextOnly ? `, parent task, ${task.status}` : ""}`} onClick={onSelect} disabled={saving}
        className={`flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 pr-2! py-2! text-left hover:bg-[var(--mantine-color-default-hover)]! ${nested ? "pl-0!" : "pl-8!"}`}>
        <Text component="span" size="10px" c="dimmed" className="whitespace-nowrap">{task.ticketId}</Text>
        <Text component="span" size="xs" c={contextOnly ? "dimmed" : undefined} className="min-w-0 wrap-anywhere">{task.title}</Text>
      </UnstyledButton>
      {next && <ActionIcon size={28} variant="subtle" color={next.status === "Done" ? "green" : "gray"}
        aria-label={`Move ${task.ticketId} to ${next.status}`} loading={saving} disabled={busy} onClick={() => onChangeStatus(next.statusId)}>
        {next.status === "Done" ? <IconCheck size={16} aria-hidden="true"/> : <IconArrowDown size={16} aria-hidden="true"/>}
      </ActionIcon>}
    </div>
    {error && <Text role="alert" size="xs" c="red" className="px-8 pb-2">{error}</Text>}
  </div>;
}
