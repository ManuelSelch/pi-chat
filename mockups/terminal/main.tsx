import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionIcon, Button, MantineProvider, Modal, Textarea, UnstyledButton, createTheme } from '@mantine/core';
import { IconTerminal2, IconFile, IconGitBranch, IconBrowser, IconArrowsMaximize, IconArrowsMinimize, IconLayoutSidebarRight, IconLayoutSidebar, IconPlayerStop, IconReload, IconChevronRight, IconArrowUp } from '@tabler/icons-react';
import { Agentation } from 'agentation';
import '@mantine/core/styles.css';
import '../browser-header/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

const params = new URLSearchParams(location.search);
if (params.get('embed') === '1') document.documentElement.dataset.embedded = 'true';
type Shell = { lines: string[]; command: string; running: boolean; service: boolean; editor: boolean; file: string };
const initialShell = (second = false): Shell => ({
  lines: second ? ['$ git status --short', ' M README.md'] : ['$ npm run dev', '', '> pi-chat dev', '  Local:   http://localhost:3000/', '', 'Server ready. Watching for changes…'],
  command: '', running: params.get('state') !== 'stopped', service: !second && params.get('state') !== 'stopped', editor: params.get('state') === 'editor' && !second,
  file: '# Pi Chat\n\nMy development workspace.\n',
});
function TerminalMockup() {
  const [session, setSession] = useState(0);
  const [shells, setShells] = useState([initialShell(), initialShell(true)]);
  const [panel, setPanel] = useState('terminal');
  const [opened, setOpened] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [sessions, setSessions] = useState(true);
  const [confirm, setConfirm] = useState<'stop' | 'restart' | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const shell = shells[session]!;
  const patch = (update: Partial<Shell>) => setShells(current => current.map((item, index) => index === session ? { ...item, ...update } : item));
  useEffect(() => bottom.current?.scrollIntoView(), [shell.lines, opened, panel]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || shell.editor || confirm) return;
      setExpanded(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [shell.editor, confirm]);
  const execute = () => {
    const command = shell.command.trim();
    if (!command) return;
    if (command === 'clear') return patch({ lines: [], command: '' });
    if (command === 'exit') return patch({ running: false, command: '', service: false });
    if (command.startsWith('nano')) return patch({ editor: true, command: '', lines: [...shell.lines, `$ ${command}`] });
    const output = command === 'pwd' ? [session ? '/Users/dev/projects/pi-chat' : '/Users/dev/.worktrees/pi-chat/feat-terminal']
      : command === 'ls' ? ['docs/  packages/  plugins/  README.md  package.json']
      : command.startsWith('cat ') ? shell.file.trimEnd().split('\n')
      : command.startsWith('git status') ? ['On branch feat/terminal', 'nothing to commit, working tree clean']
      : command.startsWith('npm run') ? ['  Local:   http://localhost:3000/', 'Server ready. Watching for changes…']
      : ['Mockup: try pwd, ls, cat README.md, nano README.md, git status, npm run dev or clear.'];
    patch({ lines: [...shell.lines, `$ ${command}`, ...output], command: '', service: command.startsWith('npm run') });
  };
  const interrupt = () => patch({ lines: [...shell.lines, '^C'], service: false, command: '' });
  const reset = (stop: boolean) => { patch({ lines: stop ? [...shell.lines, '\n[Terminal stopped]'] : [], running: !stop, service: false, command: '', editor: false }); setConfirm(null); };
  return <div className="workspace">
    <header className="workspace-header">
      <ActionIcon variant="subtle" color="gray" aria-label="Toggle sessions" onClick={() => setSessions(!sessions)}><IconLayoutSidebar size={18}/></ActionIcon>
      <div className="breadcrumb"><span>pi-chat</span><IconChevronRight size={12}/><span>{session ? 'main' : 'feat/terminal'}</span></div>
      <div className="ready"><i/>Ready</div>
      <div className="layout-actions">
        {opened && <ActionIcon variant="subtle" color="gray" aria-label={expanded ? 'Restore split view' : 'Expand terminal'} onClick={() => setExpanded(!expanded)}>{expanded ? <IconArrowsMinimize size={18}/> : <IconArrowsMaximize size={18}/>}</ActionIcon>}
        {!expanded && <ActionIcon variant={opened ? 'light' : 'subtle'} color="gray" aria-label="Toggle side panel" onClick={() => setOpened(!opened)}><IconLayoutSidebarRight size={18}/></ActionIcon>}
      </div>
    </header>
    <div className="workspace-body" data-expanded={expanded} data-opened={opened}>
      {sessions && <aside className="session-list"><div className="session-section">Now</div>{['Terminal plugin', 'Update documentation'].map((name, index) => <UnstyledButton key={name} className={`session-choice ${session === index ? 'session-current' : ''}`} onClick={() => setSession(index)}><span>pi-chat</span><strong>{name}</strong><small>{index ? 'main' : 'feat/terminal'}</small></UnstyledButton>)}</aside>}
      <div className="chat-column"><div className="transcript"><div className="user-message">I want Pi Chat to be my development environment, without leaving it for daily tasks.</div><div className="assistant-message">The terminal lives beside your conversation. Run a service here, check it in Browser, and keep working with Pi.</div><div className="tool-line"><IconChevronRight size={12}/> Read 3 files</div><div className="assistant-message">Each session has its own shell in its project directory. Hiding this panel won’t stop your service.</div></div><div className="composer-area"><div className="composer"><textarea aria-label="Message Pi" placeholder="Message Pi…"/><div><span>Claude Sonnet 4.6</span><span>Thinking: medium</span><ActionIcon variant="light" color="gray" size="sm" aria-label="Send message (simulated)"><IconArrowUp size={15}/></ActionIcon></div></div><div className="workspace-path">{session ? '~/projects/pi-chat' : '~/.worktrees/pi-chat/feat-terminal'}</div></div></div>
      {opened && <section className="panel terminal-panel" aria-label="Side panel">
        <div className="panel-header"><div className="tabs" role="tablist" aria-label="Side panel">{[{ id: 'changes', label: 'Changes', Icon: IconGitBranch }, { id: 'files', label: 'Files', Icon: IconFile }, { id: 'browser', label: 'Browser', Icon: IconBrowser }, { id: 'terminal', label: 'Terminal', Icon: IconTerminal2 }].map(({ id, label, Icon }) => <UnstyledButton key={id} role="tab" aria-selected={panel === id} aria-label={label} className={`tab ${panel === id ? 'selected' : ''}`} onClick={() => setPanel(id)}><Icon size={15}/><span>{label}</span></UnstyledButton>)}</div>
          {panel === 'terminal' && <div className="browser-actions"><ActionIcon variant="subtle" color="gray" size={28} aria-label="Restart terminal" onClick={() => shell.running ? setConfirm('restart') : reset(false)}><IconReload size={15}/></ActionIcon><ActionIcon variant="subtle" color="gray" size={28} aria-label="Stop terminal" disabled={!shell.running} onClick={() => setConfirm('stop')}><IconPlayerStop size={15}/></ActionIcon></div>}
        </div>
        {panel === 'terminal' ? <>
          {shell.editor && shell.running ? <div className="nano" data-element="nano-editor"><div className="nano-heading"><span>GNU nano</span><span>README.md</span></div><Textarea aria-label="File content (simulated nano)" value={shell.file} onChange={event => patch({ file: event.currentTarget.value })} onKeyDown={event => { if (!event.ctrlKey) return; if (event.key === 'x') { event.preventDefault(); patch({ editor: false }); } if (event.key === 'o') event.preventDefault(); }} autosize={false}/><div className="nano-footer"><Button variant="subtle" color="gray" size="compact-xs" onClick={() => patch({ editor: false })}>^X Exit</Button><span>^O Write Out</span></div></div>
          : <div className="terminal-screen" data-element="terminal-output" onClick={event => { if (!window.getSelection()?.toString() && !(event.target instanceof HTMLButtonElement)) input.current?.focus(); }}><pre>{shell.lines.join('\n')}</pre>{shell.running && (shell.service ? <div className="service-cursor" aria-label="Service running">▍</div> : <form className="prompt" onSubmit={event => { event.preventDefault(); execute(); }}><span>$</span><input ref={input} aria-label="Terminal command (simulated)" autoComplete="off" spellCheck={false} value={shell.command} onChange={event => patch({ command: event.currentTarget.value })} onKeyDown={event => { if (event.ctrlKey && event.key === 'c' && !window.getSelection()?.toString()) { event.preventDefault(); interrupt(); } }}/></form>)}{shell.running && shell.service && <Button className="interrupt" color="gray" variant="subtle" size="compact-xs" onClick={interrupt}>^C</Button>}{!shell.running && <Button variant="light" color="gray" size="xs" onClick={() => reset(false)}>Start terminal</Button>}<div ref={bottom}/></div>}
        </> : panel === 'browser' ? <div className="fake-preview"><div className="fake-address">http://localhost:3000</div><h2>Pi Chat</h2><p>{shell.service ? 'Development server is running.' : 'No service running in this session.'}</p></div> : <div className="empty-panel">{panel === 'changes' ? 'No changes' : 'README.md'}</div>}
      </section>}
    </div>
    <Modal opened={!!confirm} onClose={() => setConfirm(null)} title={confirm === 'stop' ? 'Stop terminal?' : 'Restart terminal?'} withCloseButton={false} centered size="xs">{confirm === 'stop' && <p className="confirm-copy">This ends the shell and all processes started in it. Unsaved editor changes will be lost.</p>}<div className="confirm-actions"><Button variant="subtle" color="gray" onClick={() => setConfirm(null)}>Cancel</Button><Button color="red" onClick={() => reset(confirm === 'stop')}>{confirm === 'stop' ? 'Stop terminal' : 'Restart terminal'}</Button></div></Modal>
  </div>;
}
const theme = createTheme({ primaryColor: 'gray', defaultRadius: 'sm', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark"><TerminalMockup/>{import.meta.env.DEV && <Agentation/>}</MantineProvider>);
