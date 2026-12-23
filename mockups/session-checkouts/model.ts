export const projects = [
  { id: 'pi-chat', name: 'Pi Chat', primary: 'develop', worktrees: ['fix/login-retry', 'feat/session-navigation'] },
  { id: 'studio-pilot', name: 'StudioPilot', primary: 'main', worktrees: ['feat/review-queue'] },
] as const;
export type ProjectId = typeof projects[number]['id'];
export const projectById = (id: ProjectId) => projects.find(project => project.id === id)!;

export type Session = {
  id: string;
  project: ProjectId;
  title: string;
  checkout: string;
  prompt?: string;
  reply?: string;
  draft?: string;
  status?: 'running' | 'ready' | 'later' | 'archived';
  missing?: boolean;
};

export const sessions: Session[] = [
  { id: 'retry', project: 'pi-chat', title: 'Fix flaky login', checkout: 'fix/login-retry', status: 'ready',
    prompt: 'Can you fix the login retry? The second request sometimes uses a stale token.',
    reply: 'The retry was keeping the token from the first request. It now reads the refreshed token before trying again. The regression test passes.',
    draft: 'Can you run the full auth suite too?' },
  { id: 'review', project: 'pi-chat', title: 'Review retry tests', checkout: 'fix/login-retry', status: 'running',
    prompt: 'Review the retry tests for gaps. Don’t edit anything yet.',
    reply: 'I found one missing case: the first refresh succeeds, but the second request still returns 401.' },
  { id: 'nav', project: 'pi-chat', title: 'Sketch session navigation', checkout: 'feat/session-navigation', status: 'ready',
    prompt: 'Map out how the sidebar and Quick Switcher share session state.',
    reply: 'Both views can use the same session catalogue. Selection and checkout identity can stay separate.' },
  { id: 'notes', project: 'pi-chat', title: 'Update release notes', checkout: 'develop', status: 'ready',
    prompt: 'Summarize the changes for the next desktop release.' },
  { id: 'startup', project: 'pi-chat', title: 'Investigate slow startup', checkout: 'develop', status: 'later' },
  { id: 'old', project: 'pi-chat', title: 'Review window shortcuts', checkout: 'develop', status: 'archived' },
  { id: 'queue', project: 'studio-pilot', title: 'Review queue layout', checkout: 'feat/review-queue', status: 'ready' },
  { id: 'empty', project: 'studio-pilot', title: 'Polish empty states', checkout: 'main', status: 'ready' },
];

export const missingSession: Session = { id: 'missing', project: 'pi-chat', title: 'Review keyboard shortcuts', checkout: 'fix/keyboard-shortcuts', missing: true,
  prompt: 'Check the shortcuts for closing and reopening a session.',
  reply: 'Closing the view leaves background work running. Reopening the session restores its transcript.' };
