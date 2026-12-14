import { Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight, IconSearch } from "@tabler/icons-react";
import type { KaneoGroup, KaneoStatusOption, KaneoTask } from "../../contract.js";
import { StatusIcon } from "./StatusIcon.js";
import { TaskRow } from "./TaskRow.js";
import { taskTree, type TaskNode } from "./task-tree.js";

const groups: KaneoGroup[] = ["Todo", "In progress", "In review", "Backlog", "Done"];

export interface TaskListProps {
  tasks: KaneoTask[];
  query: string;
  collapsed: string[];
  onSearch(query: string): void;
  onToggle(group: string): void;
  onSelect(id: string): void;
  nextStatuses: Partial<Record<KaneoGroup, KaneoStatusOption>>;
  changingTaskId: string | null;
  statusError: { taskId: string; message: string } | null;
  onChangeStatus(task: KaneoTask, statusId: string): void;
}
export function TaskList({ tasks, query, collapsed, onSearch, onToggle, onSelect, nextStatuses, changingTaskId, statusError, onChangeStatus }: TaskListProps) {
  // Mantine's unlayered button reset otherwise wins over utility padding, type and hover.
  const search = query.trim().toLowerCase();
  const filtered = tasks.filter(task => `${task.ticketId} ${task.title}`.toLowerCase().includes(search));
  const byId = new Map(tasks.map(task => [task.id, task]));

  const renderTask = ({ task, contextOnly, children }: TaskNode, depth: number) => <li key={task.id}>
    <TaskRow task={task} nested={depth > 0} contextOnly={contextOnly} next={contextOnly ? undefined : nextStatuses[task.status]}
      busy={changingTaskId !== null} saving={!contextOnly && changingTaskId === task.id}
      error={!contextOnly && statusError?.taskId === task.id ? statusError.message : undefined}
      onSelect={() => onSelect(task.id)} onChangeStatus={statusId => onChangeStatus(task, statusId)}/>
    {children.length > 0 && <ul aria-label={`Subtasks of ${task.ticketId}`} role="list"
      className={`m-0 list-none p-0 ${depth < 3 ? `border-s border-[var(--mantine-color-default-border)] ps-2 ${depth === 0 ? "ms-9" : "ms-2"}` : ""}`}>
      {children.map(child => renderTask(child, depth + 1))}
    </ul>}
  </li>;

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
          {expanded && members.length > 0 && <ul role="list" className="m-0 list-none p-0">
            {taskTree(tasks, byId, new Set(members.map(task => task.id))).map(node => renderTask(node, 0))}
          </ul>}
          {expanded && !members.length && <Text size="xs" c="dimmed" className="px-8! py-2!">No tasks</Text>}
        </section>;
      })}
      {!tasks.length && !query && <Text role="status" size="sm" c="dimmed" ta="center" p="md">No tasks in this project.</Text>}
      {query.trim() && !filtered.length && <Text role="status" size="sm" c="dimmed" ta="center" p="md">No matching tasks</Text>}
    </div>
  </>;
}
