export type Choice = { value: string; label: string };
export type Toggle = { id: string; label: string; defaultValue?: boolean };
export type MockupPage = {
  id: string;
  label: string;
  path: string;
  revision: string;
  status: 'in-review' | 'approved' | 'superseded';
  archived?: boolean;
  pinned?: boolean;
  approvedVariant?: string;
  approvedVariants?: string[];
  approvedOptions?: Record<string, string>;
  variants: Choice[];
  states: Choice[];
  options?: { id: string; label: string; choices: Choice[] }[];
  toggles: Toggle[];
};

// Register pages here; the toolbar derives its controls and preview URL from this list.
export const mockupPages: MockupPage[] = [
  {
    id: 'review-transcript', label: 'Review comments in chat', path: '/review-transcript/', revision: '5', status: 'approved', approvedVariant: 'compact',
    variants: [{ value: 'compact', label: 'Compact review message' }],
    states: [{ value: 'diff', label: 'Diff viewer' }, { value: 'file', label: 'File viewer' }],
    toggles: [],
  },
  {
    id: 'files-tab-strip', label: 'Files and shared tab strip (PIC-29)', path: '/files-tab-strip/', revision: '2', status: 'approved', archived: true, approvedVariant: 'flat',
    variants: [{ value: 'flat', label: 'Flat editor tabs' }],
    states: [{ value: 'preview', label: 'One preview' }, { value: 'empty', label: 'No open files' }, { value: 'crowded', label: 'Crowded strip' }],
    toggles: [],
  },
  {
    id: 'desktop-kaneo', label: 'Desktop plugin settings', path: '/desktop-kaneo/', revision: '2', status: 'approved', archived: true, approvedVariant: 'plugin-settings',
    variants: [{ value: 'plugin-settings', label: 'Plugin settings' }],
    states: [{ value: 'unconfigured', label: 'Not configured' }, { value: 'saved', label: 'Key saved' }, { value: 'external', label: 'External server' }],
    toggles: [],
  },
  {
    id: 'new-worktree-panel', label: 'New worktree panel', path: '/new-worktree-panel/', revision: '8', status: 'approved', archived: true, approvedVariant: 'unified',
    variants: [{ value: 'unified', label: '01 Unified launcher' }, { value: 'split', label: '02 Separate shortcuts' }],
    states: [{ value: 'open', label: 'Panel open' }, { value: 'session', label: 'Start in a session' }, { value: 'no-main', label: 'Main unavailable' }],
    toggles: [],
  },
  {
    id: 'session-checkouts', label: 'Sessions and worktrees', path: '/session-checkouts/', revision: '1', status: 'in-review',
    variants: [{ value: 'composer', label: '01 Composer picker' }, { value: 'dialog', label: '02 Setup dialog' }, { value: 'drawer', label: '03 Setup panel' }],
    states: [{ value: 'home', label: 'Home' }, { value: 'shared', label: 'Shared worktree' }, { value: 'move', label: 'Move conversation' }, { value: 'missing', label: 'Missing checkout' }],
    toggles: [],
  },
  {
    id: 'pi-server-menu', label: 'Pi server menu', path: '/pi-server-menu/', revision: '2', status: 'approved', archived: true, approvedVariant: 'pi-menu',
    variants: [{ value: 'pi-menu', label: 'Pi menu' }],
    states: [{ value: 'running', label: 'Active run' }, { value: 'stopped', label: 'Explicitly stopped' }, { value: 'external', label: 'External server' }],
    toggles: [],
  },
  {
    id: 'pi-chat-icon', label: 'Pi Chat app icon', path: '/pi-chat-icon/', revision: '4', status: 'approved', archived: true, approvedVariant: 'stepped',
    variants: [{ value: 'stepped', label: 'Stepped π' }, { value: 'split', label: 'Split π' }],
    states: [{ value: 'light', label: 'Light appearance' }, { value: 'dark', label: 'Dark appearance' }],
    toggles: [],
  },
  {
    id: 'desktop-launch', label: 'macOS launch and rebuild (PIC-30)', path: '/desktop-launch/', revision: '1', status: 'approved', archived: true, approvedVariant: 'native-shell',
    variants: [{ value: 'native-shell', label: 'Native shell' }],
    states: [{ value: 'launch', label: 'Dock launch' }, { value: 'startup-error', label: 'Startup fails' }, { value: 'working', label: 'Rebuild with active run' }, { value: 'build-error', label: 'Build fails' }],
    toggles: [],
  },
  {
    id: 'settings-workspace', label: 'Settings workspace (PIC-26)', path: '/settings-workspace/', revision: '1', status: 'approved', archived: true, approvedVariant: 'section-navigation',
    variants: [{ value: 'section-navigation', label: 'Section navigation' }],
    states: [{ value: 'settings', label: 'Settings open' }, { value: 'conversation', label: 'Conversation with draft' }, { value: 'disconnected', label: 'Server disconnected' }],
    toggles: [],
  },
  {
    id: 'transcript-mermaid', label: 'Transcript Mermaid', path: '/transcript-mermaid/', revision: '1', status: 'approved', archived: true, approvedVariant: 'inline',
    variants: [{ value: 'inline', label: 'Inline diagram' }],
    states: [{ value: 'rendered', label: 'Rendered diagram' }, { value: 'streaming', label: 'Streaming source' }, { value: 'invalid', label: 'Invalid diagram' }],
    options: [{ id: 'scheme', label: 'Color scheme', choices: [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }] }],
    toggles: [],
  },
  {
    id: 'full-page-settings', label: 'Settings: Files access', path: '/full-page-settings/', revision: '2', status: 'approved', archived: true, approvedVariant: 'files-access',
    variants: [{ value: 'files-access', label: 'Files access' }],
    states: [{ value: 'open-only', label: 'Open only' }, { value: 'both-off', label: 'Both off' }, { value: 'no-view', label: 'No active view' }],
    toggles: [],
  },
  {
    id: 'follow-up-review', label: 'Follow-up review', path: '/follow-up-review/', revision: '1', status: 'approved', archived: true, approvedVariant: 'side-panel',
    variants: [{ value: 'side-panel', label: 'Pi Chat side panel' }],
    states: [{ value: 'review', label: 'Drafts ready' }, { value: 'approval', label: 'Approve a batch' },
      { value: 'empty', label: 'No follow-ups' }, { value: 'error', label: 'Explanation failed' }],
    toggles: [],
  },
  {
    id: 'plugin-rebuild', label: 'Rebuild and reload plugin', path: '/plugin-rebuild/', revision: '3', status: 'approved', archived: true, approvedVariant: 'settings',
    variants: [{ value: 'settings', label: 'Plugins settings' }],
    states: [{ value: 'normal', label: 'Build succeeds' }, { value: 'build-error', label: 'Build fails' }],
    toggles: [],
  },
  {
    id: 'shared-tree-toggle', label: 'Shared tree toggle', path: '/shared-tree-toggle/', revision: '1', status: 'approved', archived: true, approvedVariants: ['changes', 'files'],
    variants: [{ value: 'changes', label: 'Changes' }, { value: 'files', label: 'Files' }],
    states: [{ value: 'shown', label: 'Wide tree shown' }, { value: 'hidden', label: 'Wide tree hidden' }, { value: 'narrow', label: 'Narrow overlay' }],
    toggles: [],
  },
  {
    id: 'hideable-file-tree', label: 'Hideable file tree', path: '/hideable-file-tree/', revision: '2', status: 'approved', archived: true, approvedVariants: ['changes', 'files'], approvedOptions: { control: 'tree-icon' },
    variants: [{ value: 'changes', label: 'Changes' }, { value: 'files', label: 'Files' }],
    states: [{ value: 'shown', label: 'Wide tree shown' }, { value: 'hidden', label: 'Wide tree hidden' }, { value: 'narrow', label: 'Narrow overlay' }],
    options: [{ id: 'control', label: 'Tree control', choices: [{ value: 'tree-icon', label: 'Toolbar tree icon' }, { value: 'edge', label: 'Edge chevron' }] }],
    toggles: [],
  },
  {
    id: 'file-tree-sidebar', label: 'File tree sidebar', path: '/file-tree-sidebar/', revision: '1', status: 'approved', archived: true, approvedVariants: ['changes', 'files'],
    variants: [{ value: 'changes', label: 'Changes' }, { value: 'files', label: 'Files' }],
    states: [{ value: 'full', label: 'Overflowing tree' }, { value: 'compact', label: 'Short tree' }],
    options: [{ id: 'layout', label: 'Panel width', choices: [{ value: 'wide', label: 'Wide' }, { value: 'narrow', label: 'Narrow overlay' }] }],
    toggles: [],
  },
  {
    id: 'mockup-category', label: 'Mockups category', path: '/mockup-category/', revision: '1', status: 'approved', approvedVariants: ['changes', 'files'],
    variants: [{ value: 'changes', label: 'Changes' }, { value: 'files', label: 'Files' }],
    states: [{ value: 'populated', label: 'Sample files' }],
    toggles: [],
  },
  {
    id: 'activity-other-projects', label: 'Activity: Project breakdown', path: '/activity-other-projects/', revision: '2', status: 'approved', archived: true, approvedVariant: 'individual',
    variants: [{ value: 'individual', label: 'Individual projects' }],
    states: [{ value: 'populated', label: 'Sample activity' }],
    toggles: [],
  },
  {
    id: 'activity-failure-rate', label: 'Activity failure rate', path: '/activity-failure-rate/', revision: '3', status: 'approved', archived: true, approvedVariant: 'tools',
    variants: [{ value: 'tools', label: 'Tools' }],
    states: [{ value: 'populated', label: 'Sample activity' }],
    toggles: [],
  },
  {
    id: 'plugin-toolbar', label: 'Plugin toolbar', path: '/plugin-toolbar/', revision: '2', status: 'approved', archived: true, approvedVariant: 'sidebar-row',
    variants: [{ value: 'sidebar-row', label: 'Sidebar row' }],
    states: [{ value: 'idle', label: 'Ready' }, { value: 'loading', label: 'Loading Files' }, { value: 'error', label: 'Files refresh failed' }],
    options: [{ id: 'layout', label: 'Sidebar width', choices: [{ value: 'compact', label: 'Compact tabs' }, { value: 'wide', label: 'Labeled tabs' }, { value: 'narrow', label: 'Narrow with scrolling' }] }],
    toggles: [],
  },
  {
    id: 'plugin-runtime-reload', label: 'Plugin discovery and reload', path: '/plugin-runtime-reload/', revision: '4', status: 'approved', approvedVariant: 'settings',
    variants: [{ value: 'settings', label: 'Plugins settings' }],
    states: [{ value: 'normal', label: 'Normal' }, { value: 'scan-error', label: 'Rescan error' }, { value: 'reload-error', label: 'Reload error' }],
    toggles: [],
  },
  {
    id: 'compact-sidebar-tabs', label: 'Compact sidebar tabs', path: '/compact-sidebar-tabs/', revision: '2', status: 'approved', archived: true, approvedVariant: 'automatic',
    variants: [{ value: 'automatic', label: 'Automatic compact mode' }],
    states: [{ value: 'narrow', label: 'Narrow' }, { value: 'wide', label: 'Wide' }, { value: 'overflow', label: 'Overflow' }],
    toggles: [],
  },
  {
    id: 'kaneo', label: 'Kaneo tasks', path: '/kaneo/', revision: '7', status: 'approved', approvedVariant: 'compact',
    variants: [{ value: 'compact', label: 'Compact task panel' }],
    states: [{ value: 'populated', label: 'Project tasks' }, { value: 'unmapped', label: 'Repository not mapped' }, { value: 'empty', label: 'Empty project' }, { value: 'loading', label: 'Loading' }, { value: 'error', label: 'Connection error' }],
    toggles: [],
  },
  {
    id: 'kaneo-copy-worktree-name', label: 'Kaneo: Copy worktree name', path: '/kaneo/', revision: '2', status: 'approved', approvedVariant: 'copy-name',
    variants: [{ value: 'copy-name', label: 'Copy beside task ID' }],
    states: [{ value: 'populated', label: 'Project tasks' }],
    toggles: [],
  },
  {
    id: 'kaneo-edit-status', label: 'Kaneo: Edit task status', path: '/kaneo-edit-status/', revision: '2', status: 'approved', approvedVariant: 'quick-advance',
    variants: [{ value: 'quick-advance', label: 'Quick advance' }],
    states: [{ value: 'populated', label: 'Project tasks' }, { value: 'save-error', label: 'Save error' }],
    toggles: [],
  },
  {
    id: 'kaneo-subtasks', label: 'Kaneo: Subtasks', path: '/kaneo-subtasks/', revision: '3', status: 'approved', approvedVariant: 'nested',
    variants: [{ value: 'nested', label: 'Nested task rows' }],
    states: [{ value: 'populated', label: 'Project tasks' }],
    options: [{ id: 'width', label: 'Panel width', choices: [{ value: 'wide', label: 'Wide' }, { value: 'narrow', label: 'Narrow' }] }],
    toggles: [],
  },
  {
    id: 'worktree-menu-push', label: 'Worktree quickswitcher', path: '/worktree-menu-push/', revision: '3', status: 'approved', approvedVariant: 'quickswitcher',
    variants: [{ value: 'quickswitcher', label: 'Keyboard-first actions' }],
    states: [{ value: 'normal', label: 'Worktree actions' }, { value: 'header', label: 'Header only' }, { value: 'all', label: 'All results' }, { value: 'search-push', label: 'Search push' }, { value: 'first-push', label: 'First push' }, { value: 'push-error', label: 'Push rejected' }, { value: 'up-to-date', label: 'Up to date' }, { value: 'no-remote', label: 'No remote' }, { value: 'main', label: 'Primary checkout' }, { value: 'create', label: 'New worktree' }],
    toggles: [],
  },
  {
    id: 'terminal', label: 'Terminal', path: '/terminal/', revision: '4', status: 'approved', approvedVariant: 'sidebar',
    variants: [{ value: 'sidebar', label: 'Session terminal' }],
    states: [{ value: 'running', label: 'Service running' }, { value: 'editor', label: 'Nano editor' }, { value: 'stopped', label: 'Stopped' }],
    toggles: [],
  },
  {
    id: 'steering-long-prompts', label: 'Steering long prompts', path: '/steering-long-prompts/', revision: '2', status: 'approved', archived: true, approvedVariant: 'bounded',
    variants: [{ value: 'bounded', label: 'Bounded queue' }],
    states: [{ value: 'long', label: 'Long queue' }, { value: 'short', label: 'Short queue' }, { value: 'empty', label: 'Empty queue' }],
    toggles: [],
  },
  {
    id: 'lifecycle', label: 'Worktree lifecycle', path: '/worktree-lifecycle/', revision: '8', status: 'approved', approvedVariant: 'menu',
    variants: [{ value: 'menu', label: '01 Header menu' }, { value: 'bar', label: '02 Action bar' }, { value: 'panel', label: '03 Side panel' }],
    states: [{ value: 'normal', label: 'Normal' }, { value: 'main', label: 'Discuss on main' }, { value: 'move', label: 'Move' }, { value: 'move-error', label: 'Move setup error' }, { value: 'create', label: 'Create' }, { value: 'merge', label: 'Merge' }, { value: 'remove', label: 'Remove' }, { value: 'setup-error', label: 'Setup error' }],
    options: [{ id: 'risk', label: 'Git state', choices: [{ value: 'clean', label: 'Clean' }, { value: 'dirty', label: 'Uncommitted changes' }, { value: 'conflict', label: 'Merge conflict' }, { value: 'running', label: 'Agent working' }] }],
    toggles: [{ id: 'sidebar', label: 'Session sidebar' }, { id: 'merged', label: 'Already merged' }],
  },
  {
    id: 'organization', label: 'Session organization', path: '/worktree-experience/', revision: '1', status: 'superseded', archived: true,
    variants: [{ value: 'minimal', label: '01 Switcher' }, { value: 'sidebar', label: '02 Feature sidebar' }, { value: 'overview', label: '03 Feature overview' }],
    states: [{ value: 'normal', label: 'Normal' }, { value: 'create', label: 'Create feature' }, { value: 'shared', label: 'Shared worktree warning' }],
    toggles: [{ id: 'sidebar', label: 'Session sidebar', defaultValue: true }],
  },
  {
    id: 'activity-context', label: 'Activity: Context size', path: '/activity-context/', revision: '3', status: 'approved', archived: true, approvedVariant: 'distribution',
    variants: [{ value: 'distribution', label: 'Context distribution' }],
    states: [{ value: 'populated', label: 'With samples' }, { value: 'empty', label: 'No samples' }],
    options: [{ id: 'panel', label: 'Panel', choices: [{ value: 'expanded', label: 'Expanded' }, { value: 'split', label: 'Split' }] }],
    toggles: [],
  },
  {
    id: 'activity-duration-polish', label: 'Activity duration polish', path: '/activity-duration-polish/', revision: '1', status: 'approved', archived: true, approvedVariant: 'centered',
    variants: [{ value: 'centered', label: 'Centered equal columns' }],
    states: ['populated', 'unknown', 'empty', 'loading', 'error'].map(value => ({ value, label: value })),
    options: [{ id: 'panel', label: 'Panel', choices: [{ value: 'expanded', label: 'Expanded' }, { value: 'split', label: 'Split' }] }],
    toggles: [],
  },
];

export function getPageLists(pages: readonly MockupPage[] = mockupPages) {
  return {
    visible: [...pages.filter(page => page.pinned), ...pages.filter(page => !page.pinned && !page.archived)],
    archived: pages.filter(page => page.archived && !page.pinned),
  };
}

export type Selection = { page: string; variant: string; state: string; options: Record<string, string>; toggles: Record<string, boolean> };
function choice(value: string | null, choices: Choice[]) {
  return choices.find(item => item.value === value)?.value ?? choices[0]!.value;
}
export function readSelection(search: string): Selection {
  const params = new URLSearchParams(search);
  const page = mockupPages.find(item => item.id === params.get('page'))
    ?? mockupPages.find(item => !item.archived || item.pinned) ?? mockupPages[0]!;
  return {
    page: page.id, variant: choice(params.get('variant'), page.variants), state: choice(params.get('state'), page.states),
    options: Object.fromEntries((page.options ?? []).map(option => [option.id, choice(params.get(option.id), option.choices)])),
    toggles: Object.fromEntries(page.toggles.map(toggle => [toggle.id, params.has(toggle.id) ? params.get(toggle.id) === '1' : !!toggle.defaultValue])),
  };
}
export function selectionParams(selection: Selection) {
  return new URLSearchParams({ page: selection.page, variant: selection.variant, state: selection.state, ...selection.options, ...Object.fromEntries(Object.entries(selection.toggles).map(([id, value]) => [id, value ? '1' : '0'])) });
}
export function previewUrl(selection: Selection) {
  const page = mockupPages.find(item => item.id === selection.page)!;
  const params = selectionParams(selection);
  params.delete('page'); params.delete('variant');
  params.set('concept', selection.variant);
  params.set('embed', '1');
  return `${page.path}?${params}`;
}
