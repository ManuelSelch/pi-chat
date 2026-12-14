export const statuses = ['Todo', 'In progress', 'In review', 'Backlog', 'Done'] as const;
export type Status = typeof statuses[number];
export type Task = { id: string; title: string; status: Status; parent?: string };

export const sampleTasks: Task[] = [
  { id: 'PI-108', title: 'Improve the Tasks panel', status: 'In progress' },
  { id: 'PI-112', title: 'Show subtasks under their parent', status: 'In progress', parent: 'PI-108' },
  { id: 'PI-113', title: 'Keep long task titles readable in narrow sidebars', status: 'Todo', parent: 'PI-108' },
  { id: 'PI-114', title: 'Check the narrow layout', status: 'Done', parent: 'PI-108' },
  { id: 'PI-109', title: 'Fix session search', status: 'Todo' },
  { id: 'PI-105', title: 'Polish empty states', status: 'In review' },
  { id: 'PI-117', title: 'Improve file previews', status: 'Backlog' },
  { id: 'PI-101', title: 'Add quick status actions', status: 'Done' },
];

export const nextStatus: Partial<Record<Status, Status>> = {
  Todo: 'In progress',
  'In progress': 'In review',
  'In review': 'Done',
};
