export type Status = 'Todo' | 'In progress' | 'In review' | 'Backlog';
export type Task = { id: string; title: string; status: Status; assignee: string; description: string; criteria: string[]; comments: { author: string; text: string }[] };
export const statuses: Status[] = ['Todo', 'In progress', 'In review', 'Backlog'];
export const sessions = [
  { id: 'kaneo', name: 'Kaneo integration', repo: 'pi-chat', branch: 'feat/kaneo-integration', path: '~/.worktrees/pi-chat/feat-kaneo-integration', task: 'PIC-42' },
  { id: 'main', name: 'Plan next slice', repo: 'pi-chat', branch: 'main', path: '~/code/pi-chat', task: null },
  { id: 'review', name: 'Review file navigation', repo: 'pi-chat', branch: 'feat/file-navigation', path: '~/.worktrees/pi-chat/feat-file-navigation', task: 'PIC-39' },
  { id: 'studio', name: 'Material pickup', repo: 'studio-pilot', branch: 'feat/material-pickup', path: '~/.worktrees/studio-pilot/feat-material-pickup', task: 'STU-18' },
];
export const projectTasks: Record<string, Task[]> = {
  'pi-chat': [
    { id: 'PIC-42', title: 'Bring Kaneo into the workspace', status: 'In progress', assignee: 'Manuel', description: 'Browse project tasks beside the conversation. Repository mapping follows every worktree, while each session keeps its own linked task.', criteria: ['One project mapping per repository, including all worktrees.', 'Show Todo, In progress, In review and Backlog.', 'Link a task to a session only through an explicit action.'], comments: [{ author: 'Manuel', text: 'Keep it compact. Backlog can stay collapsed until I need it.' }] },
    { id: 'PIC-44', title: 'Search across conversations', status: 'Todo', assignee: 'Unassigned', description: 'Find a previous conversation without leaving the workspace.', criteria: ['Search session titles and conversation text.', 'Open the matching session without losing the current draft.'], comments: [] },
    { id: 'PIC-45', title: 'Keyboard shortcuts for panels', status: 'Todo', assignee: 'Manuel', description: 'Switch between task, file and diff panels from the keyboard.', criteria: ['Keep shortcuts discoverable in settings.', 'Do not intercept shortcuts while editing text.'], comments: [] },
    { id: 'PIC-39', title: 'Open source links in Files', status: 'In review', assignee: 'Manuel', description: 'Open file links from the conversation at the requested line.', criteria: ['Relative links resolve against the session repository.', 'Missing files show an inline error.'], comments: [{ author: 'Pi', text: 'Ready for review. Check a file link with a line anchor and a missing-file link.' }] },
    { id: 'PIC-47', title: 'Task creation from a conversation', status: 'Backlog', assignee: 'Unassigned', description: 'Capture follow-up work without switching applications.', criteria: ['Review the proposed title and description before creating a task.'], comments: [] },
    { id: 'PIC-48', title: 'Saved task filters', status: 'Backlog', assignee: 'Unassigned', description: 'Keep useful filters close at hand.', criteria: ['Filter by assignee without changing the repository mapping.'], comments: [] },
  ],
  'studio-pilot': [{ id: 'STU-18', title: 'Collect prepared material', status: 'In progress', assignee: 'Manuel', description: 'Let staff collect prepared material while leaving the remainder open.', criteria: ['Collecting part keeps the remaining material open.', 'Show one pickup for all prepared material.'], comments: [] }],
};
