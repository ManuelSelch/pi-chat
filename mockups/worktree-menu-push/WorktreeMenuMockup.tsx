import { useState } from 'react';
import { useHotkeys } from '@mantine/hooks';
import { WorktreeSwitcher } from './WorktreeSwitcher';
import { ActionIcon, Button, Loader, Select, TextInput, UnstyledButton } from '@mantine/core';
import { IconArchive, IconArrowUp, IconCheck, IconChevronDown, IconChevronRight, IconClockPause, IconGitBranch, IconLayoutSidebar, IconX } from '@tabler/icons-react';
import { MergeDialog, RemoveDialog, type Worktree } from '../worktree-lifecycle/LifecycleDialogs';

type View = 'menu' | 'create' | 'move' | 'push';
type PushState = 'ready' | 'pushing' | 'error' | 'done';
const initialTree: Worktree = { branch: 'feat/quick-open', base: 'main', title: 'Improve quick open', prompt: '', sessions: 2, merged: false, removed: false };

export function WorktreeMenuMockup() {
  const state = new URLSearchParams(location.search).get('state') ?? 'normal';
  const [tree, setTree] = useState<Worktree>({ ...initialTree, removed: state === 'main', branch: state === 'main' ? 'main' : initialTree.branch });
  const [opened, setOpened] = useState(state !== 'header');
  const [query, setQuery] = useState(state === 'search-push' ? 'push' : state === 'all' ? '' : '/ worktree');
  const [view, setView] = useState<View>(state === 'create' ? 'create' : state === 'push-error' || state === 'first-push' ? 'push' : 'menu');
  const [pushState, setPushState] = useState<PushState>(state === 'push-error' ? 'error' : state === 'up-to-date' ? 'done' : 'ready');
  const [hasUpstream, setHasUpstream] = useState(state !== 'first-push' && state !== 'no-remote');
  const [remote, setRemote] = useState<string | null>('origin');
  const [branch, setBranch] = useState('feat/keyboard-navigation');
  const [base, setBase] = useState<string | null>(tree.branch);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [empty, setEmpty] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [dialog, setDialog] = useState<'merge' | 'remove' | null>(null);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState('');
  const close = () => { if (!busy && pushState !== 'pushing') setOpened(false); };
  useHotkeys([['mod+O', event => { event.preventDefault(); setQuery(''); setView('menu'); setDialog(null); setOpened(true); }], ['mod+shift+O', event => { event.preventDefault(); setQuery(''); setView('menu'); setDialog(null); setOpened(true); }]], ['INPUT', 'TEXTAREA']);
  const openForm = (mode: 'create' | 'move') => { setBranch('feat/keyboard-navigation'); setBase(tree.branch); setView(mode); };
  const fresh = (primary: boolean) => { if (primary) setTree({ ...tree, branch: 'main', removed: true }); setEmpty(true); setOpened(false); setNotice(`New session opened in ${primary ? 'main' : tree.branch}.`); };
  const create = async () => {
    if (!branch.trim() || !base || busy) return;
    setBusy(true);
    await new Promise(resolve => setTimeout(resolve, 900));
    setTree({ ...initialTree, branch: branch.trim(), base, sessions: 1 });
    setHasUpstream(false); setPushState('ready'); setEmpty(view === 'create'); setBusy(false); setOpened(false);
    setNotice(view === 'create' ? `New worktree session opened in ${branch.trim()}.` : `Session moved to ${branch.trim()}.`);
  };
  const push = async () => {
    setView('push'); setPushState('pushing');
    await new Promise(resolve => setTimeout(resolve, 1100));
    if (state === 'push-error') { setPushState('error'); return; }
    setHasUpstream(true); setPushState('done'); setNotice(`Pushed to ${remote}/${tree.branch}.`);
  };
  const pushClick = () => { if (hasUpstream) void push(); else setView('push'); };
  return <div className="prototype">
    <header className="app-header">
      <ActionIcon aria-label="Sessions" variant="subtle" color="gray" onClick={() => setSidebar(!sidebar)}><IconLayoutSidebar size={18}/></ActionIcon>
      <span className="repository">pi-chat</span><IconChevronRight size={12} className="muted"/>
      <UnstyledButton className="branch-menu" aria-label="Worktree actions" onClick={() => { setQuery('/ worktree'); setView('menu'); setOpened(true); }}><IconGitBranch size={14}/><span>{tree.branch}</span><IconChevronDown size={12}/></UnstyledButton>
      <WorktreeSwitcher opened={opened} query={query} onQuery={setQuery} onClose={close} branch={tree.branch} primary={tree.removed} merged={tree.merged} disabledPush={pushState === 'done' || state === 'no-remote'} pushDetail={state === 'no-remote' ? 'No remote' : pushState === 'done' ? 'Up to date' : hasUpstream ? '3 commits to push' : 'Set upstream'} page={view === 'menu' ? null : view === 'create' ? 'New worktree' : view === 'move' ? 'Move session to worktree' : 'Push branch'} onBack={() => { if (!busy && pushState !== 'pushing') setView('menu'); }} onChoose={id => {
        if (id === 'create' || id === 'move') openForm(id);
        else if (id === 'push') pushClick();
        else if (id === 'merge' || id === 'remove') { setOpened(false); setDialog(id); }
        else if (id === 'here' || id === 'main') fresh(id === 'main');
        else { setOpened(false); setNotice(id === 'session' ? 'Session selected (simulated).' : 'Checkout opened (simulated).'); }
      }}>
        {view === 'push' ? <div className="popup-body">
          {pushState === 'pushing' ? <div className="inline-progress" role="status"><Loader size={14} color="gray"/>Pushing to {remote}…</div> : pushState === 'done' ? <div className="push-success" role="status"><IconCheck size={15}/>Up to date with {remote}/{tree.branch}</div> : <>
            {!hasUpstream && <><Select label="Remote" size="xs" value={remote} onChange={setRemote} data={['origin', 'upstream']} allowDeselect={false} comboboxProps={{ withinPortal: false }}/><p className="consequence">First push sets {remote}/{tree.branch} as upstream.</p></>}
            {pushState === 'error' && <div className="warning" role="alert">Push rejected: remote has newer commits. Fetch and reconcile them, then retry. No force push was attempted.</div>}
            <div className="dialog-footer"><Button size="compact-xs" color="gray" onClick={() => void push()}>{pushState === 'error' ? 'Retry push' : hasUpstream ? 'Push' : 'Push & set upstream'}</Button></div>
          </>}
        </div> : <div className="popup-body">{busy ? <div className="inline-progress" role="status"><Loader size={14} color="gray"/>{view === 'create' ? 'Preparing session…' : 'Moving session…'}</div> : <form className="quick-create-form" onSubmit={event => { event.preventDefault(); void create(); }}>
          <TextInput key={view} data-autofocus autoFocus aria-label="Branch name" placeholder="Branch name" size="xs" required value={branch} onChange={event => setBranch(event.currentTarget.value)}/>
          <div className="create-bottom"><IconGitBranch size={13}/><span>From</span><Select aria-label="Base branch" className="base-picker" size="xs" value={base} onChange={setBase} data={[...new Set([tree.branch, 'main', 'develop'])]} allowDeselect={false} comboboxProps={{ withinPortal: false }}/><Button size="compact-xs" color="gray" type="submit" disabled={!branch.trim() || !base}>{view === 'create' ? 'Create' : 'Move'}</Button></div>
        </form>}</div>}
      </WorktreeSwitcher>
      <span className="spacer"/><span className="ready-label">Ready</span>
      <ActionIcon aria-label="Move current session to Later" variant="subtle" color="gray" onClick={() => setNotice('Session moved to Later (simulated).')}><IconClockPause size={18}/></ActionIcon>
      <ActionIcon aria-label="Archive current session" variant="subtle" color="gray" onClick={() => { setEmpty(true); setNotice('Session archived (simulated).'); }}><IconArchive size={18}/></ActionIcon>
      <ActionIcon aria-label="Close current session view" variant="subtle" color="gray" onClick={() => { setEmpty(true); setNotice('Session view closed (simulated).'); }}><IconX size={18}/></ActionIcon>
    </header>
    <div className="app-body">{sidebar && <aside className="session-sidebar"><div className="sidebar-label">Now</div><UnstyledButton className="existing-session" onClick={() => { setEmpty(false); setSidebar(false); }}><small>pi-chat</small><span>Improve quick open</span></UnstyledButton></aside>}
      <main className="workspace"><div className="chat-column">
        {notice && <div className="notice" role="status"><IconCheck size={15}/><span>{notice}</span><ActionIcon aria-label="Dismiss status" size="xs" variant="subtle" color="gray" onClick={() => setNotice('')}><IconX size={14}/></ActionIcon></div>}
        <div className="transcript"><div className="session-caption">{empty ? 'New session' : 'Improve quick open'}</div>{!empty && <><div className="user-message">Add keyboard navigation to quick open and keep focus in the composer.</div><div className="assistant-message"><div className="speaker">Pi</div><p>Keyboard navigation is implemented. Arrow keys move through results, Enter opens the selection, and Escape returns focus to the composer.</p><div className="tool-summary"><IconCheck size={13}/>8 files changed <span>3 commits</span></div><p>The changes are committed on <code>{tree.branch}</code>.</p></div></>}{sent && <div className="user-message">{sent}</div>}</div>
        <div className="composer-area"><form className="composer" onSubmit={event => { event.preventDefault(); setSent(message); setMessage(''); }}><textarea aria-label="Message Pi" placeholder="Message Pi…" value={message} onChange={event => setMessage(event.currentTarget.value)}/><div className="composer-controls"><span>Claude Sonnet 4.6</span><IconChevronDown size={11}/><span className="thinking">Thinking: medium</span><ActionIcon aria-label="Send simulated message" color="gray" variant="light" type="submit" disabled={!message.trim()}><IconArrowUp size={16}/></ActionIcon></div></form></div>
      </div></main>
    </div>
    <MergeDialog opened={dialog === 'merge'} tree={tree} risk="clean" onClose={() => setDialog(null)} onMerge={remove => { setTree({ ...tree, merged: true, removed: remove, branch: remove ? 'main' : tree.branch }); setDialog(null); setNotice('Merged into main (simulated).'); }}/>
    <RemoveDialog opened={dialog === 'remove'} tree={tree} risk="clean" onClose={() => setDialog(null)} onRemove={() => { setTree({ ...tree, removed: true, branch: 'main' }); setDialog(null); setEmpty(true); setNotice('Worktree removed; branch and conversations kept (simulated).'); }}/>
  </div>;
}
