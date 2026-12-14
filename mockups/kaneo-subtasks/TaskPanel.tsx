import { useState } from 'react';
import { ActionIcon, TextInput, UnstyledButton } from '@mantine/core';
import { IconArrowLeft, IconChevronDown, IconChevronRight, IconClipboardList, IconSearch } from '@tabler/icons-react';
import { sampleTasks, statuses, type Status, type Task } from './data';
import { StatusMark, TaskRow } from './TaskRow';

export function TaskPanel({ narrow }: { narrow: boolean }) {
  const [tasks, setTasks] = useState(sampleTasks);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Status[]>(['Backlog', 'Done']);
  const [selectedId, setSelectedId] = useState<string>();
  const selected = tasks.find(task => task.id === selectedId);
  const move = (id: string, status: Status) => setTasks(items => items.map(task => task.id === id ? { ...task, status } : task));

  const search = query.trim().toLowerCase();
  const matches = tasks.filter(task => `${task.id} ${task.title}`.toLowerCase().includes(search));
  const byId = new Map(tasks.map(task => [task.id, task]));

  const groupTree = (status: Status) => {
    const members = new Set(matches.filter(task => task.status === status).map(task => task.id));
    const visible = new Set(members);
    for (const member of members) {
      let parent = byId.get(member)?.parent;
      while (parent && byId.has(parent) && !visible.has(parent)) {
        visible.add(parent);
        parent = byId.get(parent)?.parent;
      }
    }

    const renderTask = (task: Task) => {
      const children = tasks.filter(child => child.parent === task.id && visible.has(child.id));
      return <li key={task.id}>
        <TaskRow task={task} contextOnly={!members.has(task.id)} onOpen={() => setSelectedId(task.id)} onMove={status => move(task.id, status)} />
        {children.length > 0 && <ul className="task-children" aria-label={`Subtasks of ${task.id}`}>{children.map(renderTask)}</ul>}
      </li>;
    };

    const roots = tasks.filter(task => visible.has(task.id) && (!task.parent || !byId.has(task.parent)));
    return { rows: roots.map(renderTask), count: members.size };
  };

  return <main className={`tasks-panel${narrow ? ' narrow' : ''}`} aria-label="Kaneo task panel" data-element="Tasks panel">
    <header className="panel-heading"><IconClipboardList size={15} aria-hidden="true" />Tasks</header>
    {selected ? <section className="task-detail">
      <div className="detail-meta"><ActionIcon variant="subtle" color="gray" aria-label="Back to task list" onClick={() => setSelectedId(undefined)}><IconArrowLeft size={17} /></ActionIcon>{selected.id}</div>
      <h1>{selected.title}</h1>
      <div className="detail-meta"><StatusMark status={selected.status} />{selected.status}</div>
    </section> : <>
      <div className="task-search"><TextInput size="xs" value={query} aria-label="Search tasks" placeholder="Search tasks…" leftSection={<IconSearch size={14} />} onChange={event => {
        if (event.currentTarget.value.trim() && !search) setCollapsed([]);
        setQuery(event.currentTarget.value);
      }} /></div>
      <div className="task-groups">
        {statuses.map(status => {
          const { rows, count } = groupTree(status);
          const expanded = !collapsed.includes(status);
          return <section key={status} aria-label={status}>
            <UnstyledButton className="group-heading" aria-expanded={expanded} onClick={() => setCollapsed(groups => expanded ? [...groups, status] : groups.filter(group => group !== status))}>
              {expanded ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />}
              <StatusMark status={status} />{status}<span className="group-count">{count}</span>
            </UnstyledButton>
            {expanded && (rows.length > 0 ? <ul className="task-roots">{rows}</ul> : <p className="group-empty">No tasks</p>)}
          </section>;
        })}
        {!matches.length && <p className="group-empty" role="status">No matching tasks</p>}
      </div>
    </>}
  </main>;
}
