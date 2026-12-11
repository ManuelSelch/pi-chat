import { Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconCheck, IconChevronDown, IconChevronRight, IconCircle, IconCircleDashed, IconCircleHalf2, IconSearch } from "@tabler/icons-react";
import type { KaneoGroup, KaneoTask } from "../../contract.js";

const groups: KaneoGroup[] = ["Todo", "In progress", "In review", "Backlog"];
export function StatusIcon({ status }: { status: KaneoGroup }) {
  const Icon = status === "In progress" ? IconCircleHalf2 : status === "In review" ? IconCheck : status === "Backlog" ? IconCircleDashed : IconCircle;
  const color = status === "In progress" ? "var(--mantine-color-yellow-6)" : status === "In review" ? "var(--mantine-color-violet-5)" : "var(--mantine-color-dimmed)";
  return <Icon size={15} color={color} aria-hidden="true"/>;
}

export interface TaskListProps {
  tasks: KaneoTask[];
  query: string;
  collapsed: string[];
  onSearch(query: string): void;
  onToggle(group: string): void;
  onSelect(id: string): void;
}
export function TaskList({ tasks, query, collapsed, onSearch, onToggle, onSelect }: TaskListProps) {
  // Mantine's unlayered button reset otherwise wins over utility padding, type and hover.
  const filtered = tasks.filter(task => `${task.ticketId} ${task.title}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <div className="p-3"><TextInput aria-label="Search tasks" placeholder="Search tasks…" size="xs" leftSection={<IconSearch size={14}/>} value={query} onChange={event => onSearch(event.currentTarget.value)}/></div>
    <div className="min-h-0 flex-1 overflow-y-auto pb-3">
      {groups.map(group => {
        const members = filtered.filter(task => task.status === group);
        const expanded = !collapsed.includes(group);
        return <section key={group} aria-label={group} className="mb-1">
          <UnstyledButton onClick={() => onToggle(group)} aria-expanded={expanded} aria-label={`${group} (${members.length})`} className="flex w-full items-center gap-2 px-3! py-2! text-xs! hover:bg-[var(--mantine-color-default-hover)]!">
            {expanded ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/>}<StatusIcon status={group}/><span className="font-medium">{group}</span><Text component="span" size="xs" c="dimmed">{members.length}</Text>
          </UnstyledButton>
          {expanded && members.map(task => <UnstyledButton key={task.id} aria-label={`${task.ticketId} ${task.title}`} onClick={() => onSelect(task.id)} className="block w-full px-8! py-2! text-left hover:bg-[var(--mantine-color-default-hover)]!">
            <Text size="10px" c="dimmed" mb={2}>{task.ticketId}</Text><Text size="xs" className="break-words">{task.title}</Text>
          </UnstyledButton>)}
          {expanded && !members.length && <Text size="xs" c="dimmed" className="px-8! py-2!">No tasks</Text>}
        </section>;
      })}
      {!tasks.length && !query && <Text role="status" size="sm" c="dimmed" ta="center" p="md">No tasks in this project.</Text>}
      {query.trim() && !filtered.length && <Text role="status" size="sm" c="dimmed" ta="center" p="md">No matching tasks</Text>}
    </div>
  </>;
}
