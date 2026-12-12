import { useState } from 'react';
import { Tabs } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { IconBrowser, IconClipboardList, IconFile, IconGitCompare, IconTerminal2 } from '@tabler/icons-react';

const panels = [
  { id: 'files', label: 'Files', Icon: IconFile, rows: ['README.md', 'package.json', 'src/'] },
  { id: 'changes', label: 'Changes', Icon: IconGitCompare, rows: ['SidePanelProvider.tsx', 'styles.css'] },
  { id: 'tasks', label: 'Tasks', Icon: IconClipboardList, rows: ['Polish narrow sidebar tabs', 'Review keyboard navigation'] },
  { id: 'browser', label: 'Browser', Icon: IconBrowser, rows: ['Local preview'] },
  { id: 'terminal', label: 'Terminal', Icon: IconTerminal2, rows: ['~/projects/pi-chat'] },
];

function SidebarTabs() {
  const [active, setActive] = useState<string | null>('files');
  const { ref, width } = useElementSize();
  const compact = width > 0 && width < 470;

  return (
    <Tabs value={active} onChange={setActive} data-compact={compact}>
      <div className="panel-header" ref={ref}>
        <Tabs.List aria-label="Panel views" className="panel-tabs" data-element="Sidebar tab strip">
          {panels.map(({ id, label, Icon }) => (
            <Tabs.Tab key={id} value={id} aria-label={label} className="panel-tab" data-element={`${label} tab`}>
              <Icon size={16} aria-hidden="true" />
              {!compact && <span>{label}</span>}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </div>
      {panels.map(({ id, rows, Icon }) => (
        <Tabs.Panel key={id} value={id} className="panel-content">
          <ul>{rows.map(row => <li key={row}><Icon size={15} aria-hidden="true" />{row}</li>)}</ul>
        </Tabs.Panel>
      ))}
    </Tabs>
  );
}

export function SidebarTabsMockup({ size }: { size: string | null }) {
  const layout = size === 'wide' || size === 'overflow' ? size : 'narrow';
  return (
    <div className="workspace">
      <header className="workspace-header">pi-chat / Sidebar tabs</header>
      <div className="workspace-body">
        <main className="chat-pane">
          <p className="user-message">Can we fit more tabs in the sidebar?</p>
          <p>The sidebar can switch to icons when there isn’t room for labels.</p>
        </main>
        <aside className="side-panel" aria-label="Side panel" data-size={layout} data-element="Side panel">
          <SidebarTabs />
        </aside>
      </div>
    </div>
  );
}
