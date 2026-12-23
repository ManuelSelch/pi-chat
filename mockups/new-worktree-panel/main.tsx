import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionIcon, Button, createTheme, MantineProvider, Modal, Popover, Textarea, TextInput } from '@mantine/core';
import { IconCommand, IconFolder, IconGitBranch, IconPlus, IconSearch, IconX } from '@tabler/icons-react';
import { Agentation } from 'agentation';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';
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
  const [palette, setPalette] = useState(false);
  const [command, setCommand] = useState('');
  const [branch, setBranch] = useState('');
  const [current, setCurrent] = useState(true);
  const [draft, setDraft] = useState('Keep the create action keyboard-friendly.');
  const [newDraft, setNewDraft] = useState('');
  const composer = useRef<HTMLTextAreaElement>(null);

  function focusComposer() {
    requestAnimationFrame(() => composer.current?.focus());
  }
  function closePanel() {
    setPanel(false);
    focusComposer();
  }
  function create(newBranch: string) {
    setBranch(newBranch);
    setNewDraft('');
    setCurrent(false);
    closePanel();
  }
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      setPanel(false);
      setCommand('');
      setPalette(value => !value);
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, []);

  const canCreate = 'new worktree'.includes(command.trim().toLowerCase());
  return <div className="worktree-demo">
    <header className="demo-header">
      <div className="demo-location"><IconFolder size={16}/><span>pi-chat</span><IconGitBranch size={15}/><code>{current ? 'feat/worktree-session-management' : branch}</code></div>
      <div className="demo-actions">
        {!current && <Button variant="subtle" color="gray" size="compact-sm" onClick={() => { setCurrent(true); focusComposer(); }}>Original session</Button>}
        <ActionIcon variant="subtle" color="gray" aria-label="Open commands" onClick={() => { setCommand(''); setPanel(false); setPalette(true); }}><IconCommand size={17}/></ActionIcon>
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
        </> : <h1>New session</h1>}
      </div>
      <div className="demo-composer">
        <Textarea ref={composer} variant="unstyled" autosize minRows={2} placeholder="Message Pi" aria-label="Message Pi"
          value={current ? draft : newDraft} onChange={event => (current ? setDraft : setNewDraft)(event.currentTarget.value)} />
      </div>
    </main>
    <Modal opened={palette} onClose={() => { setPalette(false); focusComposer(); }} returnFocus={false} title="Commands" size="sm">
      <form className="command-form" onSubmit={event => { event.preventDefault(); if (canCreate) { setPalette(false); setPanel(true); } }}>
        <TextInput data-autofocus autoFocus aria-label="Find a command" placeholder="Find a command" leftSection={<IconSearch size={16}/>}
          value={command} onChange={event => setCommand(event.currentTarget.value)}/>
        {canCreate ? <Button justify="start" type="submit" variant="light" color="gray" leftSection={<IconGitBranch size={16}/>}>New worktree</Button> : <span className="form-context">No matching commands</span>}
      </form>
    </Modal>
  </div>;
}

createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark">
  <WorktreePanelMockup state={query.get('state')} />
  {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
</MantineProvider>);
