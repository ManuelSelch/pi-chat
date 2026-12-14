import { useLayoutEffect, useRef, useState } from 'react';
import { ActionIcon, Button, Loader, Modal, Popover, SegmentedControl, Tabs, Text, TextInput } from '@mantine/core';
import {
  IconAlertCircle, IconBrowser, IconChartBar, IconChartHistogram, IconChecklist, IconFile,
  IconGitCompare, IconRefresh, IconSettings, IconSquare, IconTerminal2, IconWorld,
} from '@tabler/icons-react';
import { PanelContent } from './PanelContent';

const panels = [
  { id: 'files', label: 'Files', Icon: IconFile },
  { id: 'changes', label: 'Changes', Icon: IconGitCompare },
  { id: 'tasks', label: 'Tasks', Icon: IconChecklist },
  { id: 'browser', label: 'Browser', Icon: IconBrowser },
  { id: 'terminal', label: 'Terminal', Icon: IconTerminal2 },
  { id: 'usage', label: 'Usage', Icon: IconChartHistogram },
  { id: 'activity', label: 'Activity', Icon: IconChartBar },
] as const;
export type PanelId = typeof panels[number]['id'];
type RefreshState = 'idle' | 'loading' | 'error';

const refreshLabels: Partial<Record<PanelId, string>> = {
  files: 'files', changes: 'changes', tasks: 'tasks', browser: 'preview', usage: 'usage', activity: 'activity',
};

function RefreshAction({ target, state, onRefresh }: { target: string; state: RefreshState; onRefresh(): void }) {
  const name = state === 'error' ? `Retry ${target}` : `Refresh ${target}`;
  return (
    <ActionIcon size={28} variant="subtle" color={state === 'error' ? 'red' : 'gray'}
      aria-label={name} aria-disabled={state === 'loading' || undefined} aria-busy={state === 'loading' || undefined}
      onClick={state === 'loading' ? undefined : onRefresh}>
      {state === 'loading' ? <Loader size={14} color="gray" /> :
        state === 'error' ? <IconAlertCircle size={16} aria-hidden="true" /> : <IconRefresh size={16} aria-hidden="true" />}
    </ActionIcon>
  );
}

export function ToolbarMockup({ initial, layout }: { initial: string | null; layout: string | null }) {
  const [active, setActive] = useState<PanelId>('files');
  const [states, setStates] = useState<Partial<Record<PanelId, RefreshState>>>({
    files: initial === 'loading' || initial === 'error' ? initial : 'idle',
  });
  const [running, setRunning] = useState(true);
  const [terminalAction, setTerminalAction] = useState<'restart' | 'stop' | null>(null);
  const [settings, setSettings] = useState(false);
  const [project, setProject] = useState('Pi Chat');
  const [address, setAddress] = useState('http://localhost:5173');
  const [draftAddress, setDraftAddress] = useState(address);
  const [addressOpen, setAddressOpen] = useState(false);
  const tabList = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const list = tabList.current;
    if (!list) return;
    const fit = () => {
      list.removeAttribute('data-compact');
      list.toggleAttribute('data-compact', list.scrollWidth > list.clientWidth);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(list);
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  }, []);

  const selected = panels.find(panel => panel.id === active)!;
  const state = states[active] ?? 'idle';
  const refresh = (id: PanelId) => {
    setStates(previous => ({ ...previous, [id]: 'loading' }));
    window.setTimeout(() => setStates(previous => ({ ...previous, [id]: 'idle' })), 1200);
  };

  return (
    <div className="workspace">
      <header className="workspace-header">Pi Chat</header>
      <div className="workspace-body">
        <main className="chat-pane">
          <p>Can you check the sidebar changes?</p>
        </main>
        <aside className="sidebar" data-layout={layout ?? 'compact'} aria-label="Side panel">
          <Tabs value={active} onChange={value => {
            if (value) setActive(value as PanelId);
          }}>
            <div className="sidebar-row" data-element="Sidebar row">
              <Tabs.List ref={tabList} aria-label="Panel views" className="panel-tabs" data-element="Plugin tabs">
                {panels.map(({ id, label, Icon }) => (
                  <Tabs.Tab key={id} value={id} aria-label={label} className="panel-tab" data-element={`${label} tab`}>
                    <span className="tab-content">
                      <Icon size={16} aria-hidden="true" /><span className="tab-caption">{label}</span>
                    </span>
                  </Tabs.Tab>
                ))}
              </Tabs.List>
              <div role="group" aria-label={`${selected.label} toolbar`} className="plugin-toolbar" data-element="Plugin toolbar">
                {active === 'browser' && <Popover opened={addressOpen} onChange={setAddressOpen} position="bottom-end" trapFocus>
                  <Popover.Target>
                    <ActionIcon size={28} variant="subtle" color="gray" aria-label="Edit preview URL" onClick={() => {
                      setDraftAddress(address);
                      setAddressOpen(!addressOpen);
                    }}><IconWorld size={16} /></ActionIcon>
                  </Popover.Target>
                  <Popover.Dropdown>
                    <form onSubmit={event => {
                      event.preventDefault();
                      setAddress(draftAddress);
                      setAddressOpen(false);
                    }}>
                      <TextInput autoFocus size="xs" type="url" required aria-label="Preview URL" value={draftAddress} onChange={event => setDraftAddress(event.currentTarget.value)} />
                    </form>
                  </Popover.Dropdown>
                </Popover>}
                {refreshLabels[active] && <RefreshAction target={refreshLabels[active]} state={state} onRefresh={() => refresh(active)} />}
                {active === 'tasks' && <ActionIcon size={28} variant="subtle" color="gray" aria-label="Task settings" onClick={() => setSettings(true)}><IconSettings size={16} /></ActionIcon>}
                {active === 'terminal' && <>
                  <ActionIcon size={28} variant="subtle" color="gray" aria-label="Restart terminal" onClick={() => setTerminalAction('restart')}><IconRefresh size={16} /></ActionIcon>
                  <ActionIcon size={28} variant="subtle" color="gray" aria-label="Stop terminal" disabled={!running} onClick={() => setTerminalAction('stop')}><IconSquare size={16} /></ActionIcon>
                </>}
              </div>
            </div>
            {panels.map(({ id }) => (
              <Tabs.Panel key={id} value={id} keepMounted={false}>
                <PanelContent panel={id} state={states[id] ?? 'idle'} running={running} address={address} project={project} onRetry={() => refresh(id)} />
              </Tabs.Panel>
            ))}
          </Tabs>
        </aside>
      </div>
      <Modal opened={settings} onClose={() => setSettings(false)} title="Task settings">
        <SegmentedControl fullWidth aria-label="Project" data={['Pi Chat', 'Internal tools']} value={project} onChange={setProject} />
      </Modal>
      <Modal opened={terminalAction !== null} onClose={() => setTerminalAction(null)} title={terminalAction === 'stop' ? 'Stop terminal?' : 'Restart terminal?'}>
        <Text size="sm" mb="md">This ends the current shell.</Text>
        <Button size="xs" variant="default" onClick={() => setTerminalAction(null)} mr="xs">Cancel</Button>
        <Button size="xs" onClick={() => {
          setRunning(terminalAction === 'restart');
          setTerminalAction(null);
        }}>{terminalAction === 'stop' ? 'Stop' : 'Restart'}</Button>
      </Modal>
    </div>
  );
}
