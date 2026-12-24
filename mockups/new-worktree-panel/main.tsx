import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionIcon, Button, createTheme, MantineProvider, Modal, Popover, Textarea, TextInput } from '@mantine/core';
import { IconCommand, IconFolder, IconGitBranch, IconPlus, IconX } from '@tabler/icons-react';
import { Agentation } from 'agentation';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';
import { Launcher, type Entry, type Scope } from './Launcher';
import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

const query = new URLSearchParams(location.search);
document.body.toggleAttribute('data-dev-preview', query.get('embed') === '1');
if (import.meta.env.DEV) seedAgentationSettings();
const theme = createTheme({ primaryColor: 'gray', defaultRadius: 'sm', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });

function NewWorktreeForm({ noMain, onCancel, onCreate }: { noMain: boolean; onCancel(): void; onCreate(branch: string): void }) {
  const [name, setName] = useState('');
  return <form className="worktree-form" aria-label="New worktree" aria-describedby="new-worktree-base" data-element="New worktree panel" onSubmit={event => {
    event.preventDefault();
    if (name.trim() && !noMain) onCreate(name.trim());
  }}>
    <div className="form-heading">
      <h2>New worktree</h2>
      <ActionIcon size={28} variant="subtle" color="gray" aria-label="Close new worktree" onClick={onCancel}><IconX size={15}/></ActionIcon>
    </div>
    <div className="form-fields">
      <TextInput className="branch-input" data-autofocus autoFocus aria-label="Branch name" placeholder="Branch name" leftSection={<IconGitBranch size={16}/>}
        value={name} onChange={event => setName(event.currentTarget.value)} />
      <Button type="submit" className="create-button" color="gray" variant="white" disabled={!name.trim() || noMain}>Create</Button>
    </div>
    <p id="new-worktree-base" className={noMain ? 'form-context base-error' : 'form-context'} role={noMain ? 'status' : undefined}>
      {noMain ? <>Local <code>main</code> not found.</> : <>Starts from <code>main</code></>}
    </p>
  </form>;
}

function WorktreePanelMockup({ state }: { state: string | null }) {
  const [panel, setPanel] = useState(state !== 'session');
  const [palette, setPalette] = useState<Scope>();
  const [command, setCommand] = useState<string>();
  const [settings, setSettings] = useState(false);
  const [alternate, setAlternate] = useState(false);
  const split = query.get('concept') === 'split';
  const [branch, setBranch] = useState('');
  const [current, setCurrent] = useState(true);
  const [draft, setDraft] = useState('Keep the create action keyboard-friendly.');
  const [newDraft, setNewDraft] = useState('');
  const composer = useRef<HTMLTextAreaElement>(null);

  function focusComposer() {
    requestAnimationFrame(() => {
      const input = composer.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
  }
  function closePanel() {
    setPanel(false);
    focusComposer();
  }
  function create(newBranch: string) {
    setBranch(newBranch);
    setAlternate(false);
    setCommand(undefined);
    setNewDraft('');
    setCurrent(false);
    closePanel();
  }
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!(event.metaKey || event.ctrlKey) || (key !== 'k' && key !== 'o')) return;
      event.preventDefault();
      if (settings) return;
      setPanel(false);
      if (split && key === 'k') { setPalette(undefined); setActive(0); setCommand('/'); focusComposer(); }
      else setPalette(split ? 'open' : 'all');
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [split, settings]);

  function pick(entry: Entry) {
    setPalette(undefined);
    setActive(0);
    setCommand(entry === 'review' ? '/review ' : undefined);
    if (entry === 'worktree') { setPanel(true); return; }
    if (entry === 'settings') { setSettings(true); return; }
    if (entry === 'new') create(current ? 'feat/worktree-session-management' : branch);
    if (entry === 'open') { setAlternate(true); setBranch('main'); setCurrent(false); setNewDraft(''); }
    focusComposer();
  }
  const argument = command?.match(/^\/review (\S*)$/)?.[1];
  const options = argument !== undefined ? ['main', 'feat/worktree-session-management'].filter(value => value.includes(argument)) :
    command?.startsWith('/') && !command.includes(' ') ? ['/review', 'New worktree'].filter(value => value.toLowerCase().includes(command.slice(1).toLowerCase())) : [];
  const [active, setActive] = useState(0);
  function choose(item: string) {
    setActive(0);
    if (argument !== undefined) { setCommand('/review ' + item + ' '); focusComposer(); }
    else pick(item === '/review' ? 'review' : 'worktree');
  }
  return <div className="worktree-demo">
    <header className="demo-header">
      <div className="demo-location"><IconFolder size={16}/><span>pi-chat</span><IconGitBranch size={15}/><code>{current ? 'feat/worktree-session-management' : branch}</code></div>
      <div className="demo-actions">
        {!current && <Button variant="subtle" color="gray" size="compact-sm" onClick={() => { setCurrent(true); focusComposer(); }}>Original session</Button>}
        <ActionIcon variant="subtle" color="gray" aria-label="Open commands" onClick={() => { setPanel(false); setPalette(split ? 'open' : 'all'); }}><IconCommand size={17}/></ActionIcon>
        <Popover opened={panel} onChange={open => { setPanel(open); if (!open) focusComposer(); }}
          returnFocus={false} trapFocus position="bottom-end" offset={10} width="min(390px, calc(100vw - 24px))">
          <Popover.Target><ActionIcon variant="default" aria-label="New worktree" aria-expanded={panel} onClick={() => panel ? closePanel() : setPanel(true)}><IconPlus size={18}/></ActionIcon></Popover.Target>
          <Popover.Dropdown className="worktree-popover"><NewWorktreeForm noMain={state === 'no-main'} onCancel={closePanel} onCreate={create}/></Popover.Dropdown>
        </Popover>
      </div>
    </header>
    <main className="demo-main">
      <div className="demo-transcript">
        {current ? <>
          <div className="demo-message">Tighten up the worktree creation flow.</div>
          <p>The existing session and its draft stay here. Creating a worktree opens a separate session.</p>
        </> : <h1>{alternate ? 'Review session navigation' : 'New session'}</h1>}
      </div>
      <div className="demo-composer">
        {options.length > 0 && <div className="composer-options" aria-label={argument === undefined ? 'Composer commands' : 'Branch arguments'}>
          {options.map((item, index) => <Button key={item} variant={index === active ? 'light' : 'subtle'} color="gray" justify="start" onClick={() => choose(item)}>{item}</Button>)}
        </div>}
        <Textarea ref={composer} variant="unstyled" autosize minRows={2} placeholder="Message Pi" aria-label="Message Pi"
          value={command ?? (current ? draft : newDraft)} onChange={event => {
            const value = event.currentTarget.value;
            setActive(0);
            if (command !== undefined || value === '/') setCommand(value);
            else (current ? setDraft : setNewDraft)(value);
          }} onKeyDown={event => {
            if (event.key === 'Escape' && command !== undefined) { event.preventDefault(); setCommand(undefined); setActive(0); }
            else if (options.length && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
              event.preventDefault(); setActive(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
            } else if (options.length && (event.key === 'Enter' || event.key === 'Tab')) {
              event.preventDefault(); choose(options[active] ?? options[0]!);
            } else if (command === '/new' && event.key === 'Enter') { event.preventDefault(); pick('new'); }
          }}/>
      </div>
    </main>
    {palette && <Launcher key={palette} scope={palette} onPick={pick} onClose={() => { setPalette(undefined); focusComposer(); }} />}
    <Modal opened={settings} onClose={() => { setSettings(false); focusComposer(); }} returnFocus={false} title="Settings" size="sm">
      <div className="form-context">Appearance &amp; keyboard</div>
    </Modal>
  </div>;
}

createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark">
  <WorktreePanelMockup state={query.get('state')} />
  {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
</MantineProvider>);
