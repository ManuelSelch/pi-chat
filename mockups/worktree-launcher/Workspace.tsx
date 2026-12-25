import { useCallback, useEffect, useState } from 'react';
import { ActionIcon, Badge, Button, CopyButton, Tabs, Textarea } from '@mantine/core';
import { IconArrowLeft, IconArrowUpRight, IconCheck, IconCopy, IconFolder, IconGitBranch, IconHome, IconMessage, IconPlus, IconSearch, IconTicket } from '@tabler/icons-react';
import { Launcher, Switcher, linkedCheckout, ticket, type Checkout } from './Launcher';

const draftText = `Work on ${ticket.id}: ${ticket.title}.\n\nKeep unsent text attached to its original conversation when switching checkouts, and restore it when returning.`;
type Page = 'home' | 'tasks' | 'task' | 'chat';
type Overlay = 'switcher' | 'create' | 'switcher-create' | 'task-create';

export function Workspace({ initial }: { initial: string | null }) {
  const [page, setPage] = useState<Page>(initial === 'task' || initial === 'linked' ? 'task' : 'home');
  const [overlay, setOverlay] = useState<Overlay | null>(initial === 'quick-open' ? 'switcher' : null);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [linked, setLinked] = useState<Checkout | null>(initial === 'linked' ? linkedCheckout : null);
  const [drafts, setDrafts] = useState<Record<string, string>>(initial === 'linked' ? { [keyFor(linkedCheckout)]: draftText } : {});

  const openSwitcher = useCallback(() => {
    setSwitcherQuery('');
    setOverlay('switcher');
  }, []);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'o') {
        event.preventDefault();
        openSwitcher();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [openSwitcher]);

  function openCheckout(value: Checkout) {
    setCheckout(value);
    setOverlay(null);
    setPage('chat');
  }
  function createCheckout(value: Checkout) {
    if (value.linked) {
      setLinked(value);
      setDrafts(previous => ({ ...previous, [keyFor(value)]: draftText }));
    }
    openCheckout(value);
  }
  return <div className="workspace">
    <header className="topbar">
      <button className="brand" onClick={() => setPage('home')}><span className="brand-mark">π</span>Pi Chat</button>
      <span className="top-divider"/>
      <nav className="navigation" aria-label="Workspace">
        <Button size="compact-sm" variant={page === 'home' ? 'light' : 'subtle'} leftSection={<IconHome size={16}/>} onClick={() => setPage('home')}>Home</Button>
        <Button size="compact-sm" variant={page === 'tasks' || page === 'task' ? 'light' : 'subtle'} leftSection={<IconTicket size={16}/>} onClick={() => setPage('tasks')}>Tasks</Button>
      </nav>
      <button className="top-switcher" aria-label="Open Quick Switcher" onClick={openSwitcher} data-element="Open Quick Switcher"><IconSearch size={16}/><span>Quick Switcher</span><kbd>⇧⌘O</kbd></button>
    </header>
    <main className="main">
      {page === 'home' && <section className="home">
        <div className="page-heading"><h1>Home</h1><ActionIcon size={28} variant="light" aria-label="New worktree" onClick={() => setOverlay('create')} data-element="Home New worktree plus"><IconPlus size={17}/></ActionIcon></div>
        <h2 className="section-label">Sessions</h2>
        <div className="session-list">
          {checkout && <button className="session-row" onClick={() => openCheckout(checkout)}><IconMessage size={17}/><span><strong>{checkout.linked ? ticket.title : 'New session'}</strong><small>{checkout.repo} <IconGitBranch size={13}/> {checkout.branch}</small></span><Badge variant="light" color="gray">Ready</Badge></button>}
          <div className="session-row"><IconMessage size={17}/><span><strong>Refine Quick Switcher keyboard shortcuts</strong><small>pi-chat <IconGitBranch size={13}/> feat/quick-switcher</small></span><Badge variant="light" color="gray">Ready</Badge></div>
          <div className="session-row"><IconMessage size={17}/><span><strong>Review server connection messages</strong><small>pi-chat <IconGitBranch size={13}/> main</small></span><Badge variant="light" color="gray">Ready</Badge></div>
        </div>
      </section>}
      {page === 'tasks' && <section className="tasks"><div className="page-heading"><h1>Tasks</h1><span className="muted">Kaneo</span></div><button className="task-row" onClick={() => setPage('task')}><IconTicket size={18}/><span className="ticket-id">{ticket.id}</span><strong>{ticket.title}</strong><IconArrowUpRight size={16}/></button></section>}
      {page === 'task' && <TaskDetail linked={linked} onBack={() => setPage('tasks')} onWork={() => { if (linked) openCheckout(linked); else setOverlay('task-create'); }}/>}
      {page === 'chat' && checkout && <section className="chat" data-element="New worktree session">
        <div className="chat-header"><div className="breadcrumb"><IconFolder size={16}/>{checkout.repo}<span>/</span><IconGitBranch size={16}/><code>{checkout.branch}</code></div>{checkout.linked && <Button size="compact-xs" variant="subtle" leftSection={<IconTicket size={15}/>} onClick={() => setPage('task')}>{ticket.id}</Button>}</div>
        <div className="empty-chat"><span className="empty-icon"><IconMessage size={22}/></span><h1>New session</h1></div>
        <div className="draft" data-element="Editable unsent session draft"><Textarea aria-label="Message draft" autosize minRows={2} maxRows={8} placeholder="Send a message…" value={drafts[keyFor(checkout)] ?? ''} onChange={event => {
          const text = event.currentTarget.value;
          setDrafts(previous => ({ ...previous, [keyFor(checkout)]: text }));
        }}/>{checkout.linked && <span className="draft-label">Unsent draft</span>}</div>
      </section>}
    </main>
    {overlay === 'switcher' && <Switcher query={switcherQuery} onQuery={setSwitcherQuery} onClose={() => setOverlay(null)} onLaunch={() => setOverlay('switcher-create')} onHome={() => { setOverlay(null); setPage('home'); }}/>}
    {(overlay === 'create' || overlay === 'switcher-create' || overlay === 'task-create') && <Launcher fromTask={overlay === 'task-create'} fromSwitcher={overlay === 'switcher-create'} onClose={() => setOverlay(overlay === 'switcher-create' ? 'switcher' : null)} onCreate={createCheckout}/>}
  </div>;
}

function keyFor(checkout: Checkout) { return `${checkout.repo}/${checkout.branch}`; }

function TaskDetail({ linked, onBack, onWork }: { linked: Checkout | null; onBack(): void; onWork(): void }) {
  return <section className="tasks" aria-label={ticket.id}>
    <div className="task-heading"><div className="task-meta"><ActionIcon aria-label="Back to tasks" size="sm" variant="subtle" onClick={onBack}><IconArrowLeft size={17}/></ActionIcon><span className="ticket-id">{ticket.id}</span></div>
      <div className="task-actions"><CopyButton value={ticket.branch}>{({ copied, copy }) => <ActionIcon size={28} variant="subtle" aria-label={copied ? 'Copied suggested worktree name' : 'Copy suggested worktree name'} onClick={copy}>{copied ? <IconCheck size={16}/> : <IconCopy size={16}/>}</ActionIcon>}</CopyButton><Button size="compact-sm" variant="white" leftSection={linked ? <IconArrowUpRight size={16}/> : <IconPlus size={16}/>} data-element="Task worktree action" onClick={onWork}>{linked ? 'Open worktree' : 'Start work'}</Button></div>
    </div>
    <h1>{ticket.title}</h1>
    <div className="task-details-meta"><Badge variant="light" color="gray">To do</Badge><span>Unassigned</span></div>
    {linked && <button className="linked-branch" type="button" onClick={onWork}><IconGitBranch size={16}/><code>{linked.branch}</code><IconArrowUpRight size={14}/></button>}
    <Tabs defaultValue="details" color="gray">
      <Tabs.List><Tabs.Tab value="details">Details</Tabs.Tab><Tabs.Tab value="comments">Comments</Tabs.Tab></Tabs.List>
      <Tabs.Panel value="details" className="task-description"><p>Keep unsent text attached to its original conversation when switching checkouts, and restore it when returning.</p><ul><li>Switching worktrees leaves the original draft intact.</li><li>Returning to the conversation restores the unsent text.</li></ul></Tabs.Panel>
      <Tabs.Panel value="comments" className="task-description muted">No comments</Tabs.Panel>
    </Tabs>
  </section>;
}
