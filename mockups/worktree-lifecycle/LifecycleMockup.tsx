import { useState } from 'react';
import { ActionIcon, Badge, Button, Menu, Popover, SegmentedControl, Select, UnstyledButton } from '@mantine/core';
import { IconAdjustmentsHorizontal, IconArrowUp, IconArrowFork, IconCheck, IconChevronDown, IconChevronRight, IconGitBranch, IconGitMerge, IconLayoutSidebar, IconLayoutSidebarRight, IconMessagePlus, IconPlus, IconTrash, IconX } from '@tabler/icons-react';
import { CreateDialog, MergeDialog, RemoveDialog, type Dialog, type Risk, type Worktree } from './LifecycleDialogs';

type Concept = 'menu' | 'bar' | 'panel';
const concepts = [{ value: 'menu', label: '01 Header menu' }, { value: 'bar', label: '02 Action bar' }, { value: 'panel', label: '03 Side panel' }];
const initialTree: Worktree = { branch: 'feat/quick-open', base: 'main', title: 'Improve quick open', sessions: 2, merged: false, removed: false, prompt: 'Add keyboard navigation to quick open and keep focus in the composer.' };

function BranchMenu({ tree, onMerge, onRemove, onHere, onMain, onMove }: { tree: Worktree; onMerge(): void; onRemove(): void; onHere(): void; onMain(): void; onMove(): void }) {
  return <Menu position="bottom-start" width={190}><Menu.Target><UnstyledButton className="branch-menu"><IconGitBranch size={14}/><span>{tree.removed ? 'main' : tree.branch}</span><IconChevronDown size={12}/></UnstyledButton></Menu.Target><Menu.Dropdown>
    <Menu.Item leftSection={<IconMessagePlus size={14}/>} onClick={onHere}>New session</Menu.Item>
    <Menu.Item leftSection={<IconMessagePlus size={14}/>} onClick={onMain}>New in main</Menu.Item>
    <Menu.Item leftSection={<IconArrowFork size={14}/>} onClick={onMove}>Move to worktree</Menu.Item><Menu.Divider/>
    <Menu.Item leftSection={<IconGitMerge size={14}/>} disabled={tree.removed || tree.merged} onClick={onMerge}>Merge</Menu.Item>
    <Menu.Item leftSection={<IconTrash size={14}/>} color="red" disabled={tree.removed} onClick={onRemove}>Remove</Menu.Item>
  </Menu.Dropdown></Menu>;
}
function ActionBar({ tree, onCreate, onMerge, onRemove }: { tree: Worktree; onCreate(): void; onMerge(): void; onRemove(): void }) {
  return <div className="worktree-bar"><IconGitBranch size={15}/><code>{tree.removed ? 'main' : tree.branch}</code>{!tree.removed && <><span className="bar-target">→ {tree.base}</span><Badge variant="light" color={tree.merged ? 'teal' : 'gray'} size="xs">{tree.merged ? 'Merged' : '3 commits'}</Badge></>}<span className="spacer"/>
    <ActionIcon aria-label="New worktree session" color="gray" variant="subtle" onClick={onCreate}><IconPlus size={16}/></ActionIcon>
    {!tree.removed && <><Button size="compact-xs" variant="light" color="gray" disabled={tree.merged} onClick={onMerge}>Merge</Button><ActionIcon aria-label="Remove worktree" color="gray" variant="subtle" onClick={onRemove}><IconTrash size={16}/></ActionIcon></>}
  </div>;
}
function WorktreePanel({ tree, risk, onCreate, onMerge, onRemove, onClose }: { tree: Worktree; risk: Risk; onCreate(): void; onMerge(): void; onRemove(): void; onClose(): void }) {
  return <aside className="worktree-panel"><div className="panel-heading"><span>Worktree</span><ActionIcon aria-label="Close worktree panel" variant="subtle" color="gray" size="sm" onClick={onClose}><IconX size={15}/></ActionIcon></div>
    <div className="panel-content"><IconGitBranch size={22} stroke={1.4}/><h2>{tree.removed ? 'Main checkout' : tree.branch}</h2><code className="directory">{tree.removed ? '~/projects/pi-chat' : `~/.worktrees/pi-chat/${tree.branch.replaceAll('/', '-')}`}</code>
      {!tree.removed && <><div className="panel-facts"><div><span>Merge target</span><code>{tree.base}</code></div><div><span>Commits ahead</span><span>{tree.merged ? 0 : 3}</span></div><div><span>Working directory</span><span className={risk === 'dirty' ? 'amber' : 'green'}>{risk === 'dirty' ? '2 modified files' : 'Clean'}</span></div><div><span>Sessions</span><span>{tree.sessions} {risk === 'running' ? '(1 working)' : '(idle)'}</span></div></div>
      <Button fullWidth color="gray" variant="light" leftSection={<IconGitMerge size={15}/>} disabled={tree.merged} onClick={onMerge}>{tree.merged ? 'Merged' : `Merge into ${tree.base}`}</Button><Button fullWidth color="red" variant="subtle" onClick={onRemove}>Remove worktree</Button></>}
      <div className="panel-create"><Button variant="default" fullWidth onClick={onCreate}>New worktree session</Button></div>
    </div>
  </aside>;
}
function Conversation({ tree, sessionTitle, notice, onDismiss }: { tree: Worktree; sessionTitle: string; notice: string; onDismiss(): void }) {
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState('');
  const [conversationContext] = useState({ primary: tree.removed, branch: tree.branch, base: tree.base });
  return <div className="chat-column">{notice && <div className="notice" role="status"><IconCheck size={15}/><span>{notice}</span><ActionIcon aria-label="Dismiss status" size="sm" variant="subtle" color="gray" onClick={onDismiss}><IconX size={14}/></ActionIcon></div>}
    <div className="transcript"><div className="session-caption">{tree.removed ? 'Main checkout' : sessionTitle}</div>
      {!tree.prompt ? <div className="empty-chat"><IconMessagePlus size={28} stroke={1.3}/><h1>{tree.removed ? 'Ready for the next task' : 'New session'}</h1></div> : <><div className="user-message">{tree.prompt}</div><div className="assistant-message"><div className="speaker">Pi</div>{conversationContext.primary ? <p>We’ve agreed on keyboard navigation. Move this conversation to a worktree when you’re ready to implement it.</p> : conversationContext.branch === 'feat/quick-open' ? <><p>Keyboard navigation is implemented. Arrow keys move through results, Enter opens the selection, and Escape returns focus to the composer.</p><div className="tool-summary"><IconCheck size={13}/>8 files changed <span>3 commits</span></div><p>The worktree is ready to merge into <code>{conversationContext.base}</code>.</p></> : <p>The session is open in <code>{conversationContext.branch}</code>. This is a mockup; no agent or setup script has run.</p>}</div></>}
      {sent && <><div className="user-message">{sent}</div><p className="muted">Mockup only. No message was sent to an agent.</p></>}
    </div><div className="composer-area"><form className="composer" onSubmit={event => { event.preventDefault(); if (!message.trim()) return; setSent(message); setMessage(''); }}><textarea aria-label="Message Pi" placeholder="Message Pi…" value={message} onChange={event => setMessage(event.currentTarget.value)}/><div className="composer-controls"><span>Claude Sonnet 4.6</span><IconChevronDown size={11}/><span className="thinking">Thinking: medium</span><ActionIcon aria-label="Send simulated message" color="gray" variant="light" type="submit" disabled={!message.trim()}><IconArrowUp size={16}/></ActionIcon></div></form></div>
  </div>;
}
export function LifecycleMockup() {
  const params = new URLSearchParams(location.search);
  const initialConcept = params.get('concept');
  const state = params.get('state');
  const [concept, setConcept] = useState<Concept>(initialConcept === 'bar' || initialConcept === 'panel' ? initialConcept : 'menu');
  const simulatedRisk = params.get('risk') ?? state;
  const [risk, setRisk] = useState<Risk>(simulatedRisk === 'dirty' || simulatedRisk === 'conflict' || simulatedRisk === 'running' ? simulatedRisk : 'clean');
  const [tree, setTree] = useState<Worktree>({ ...initialTree, title: ['main', 'move', 'move-error'].includes(state ?? '') ? 'Plan keyboard navigation' : initialTree.title, prompt: ['main', 'move', 'move-error'].includes(state ?? '') ? 'Let’s plan keyboard navigation before changing any files.' : initialTree.prompt, removed: ['main', 'move', 'move-error'].includes(state ?? ''), merged: state === 'merged' || params.get('merged') === '1' });
  const [dialog, setDialog] = useState<Dialog>(state === 'create' || state === 'setup-error' ? 'create' : state === 'move' || state === 'move-error' ? 'move' : state === 'remove' ? 'remove' : state === 'merge' || state === 'dirty' || state === 'conflict' || state === 'running' ? 'merge' : null);
  const [sidebar, setSidebar] = useState(params.get('sidebar') === '1');
  const [panel, setPanel] = useState(true);
  const [notice, setNotice] = useState('');
  const [sessionTitle, setSessionTitle] = useState(tree.title);
  const [sessionKey, setSessionKey] = useState(0);
  const create = () => setDialog('create');
  const merge = () => setDialog('merge');
  const remove = () => setDialog('remove');
  const changeConcept = (value: string) => { setConcept(value as Concept); setPanel(true); const url = new URL(location.href); url.searchParams.set('concept', value); history.replaceState(null, '', url); };
  const returnToMain = () => { setSessionKey(value => value + 1); setTree({ ...tree, removed: true, prompt: '' }); setSessionTitle('New session'); setNotice('Main checkout session opened. Worktree kept.'); };
  const newSessionHere = () => { setSessionKey(value => value + 1); setTree({ ...tree, sessions: tree.sessions + 1, prompt: '' }); setSessionTitle('New session'); setNotice(`Session opened in ${tree.removed ? 'main' : tree.branch}.`); };
  const creationControl = <CreateDialog key={`create-${dialog}`} opened={dialog === 'create'} setupError={state === 'setup-error'} onOpen={create} onClose={() => setDialog(null)} onCreate={(branch, base) => { setSessionKey(value => value + 1); setTree({ branch, base, merged: false, removed: false, prompt: '', title: 'New worktree session', sessions: 1 }); setSessionTitle('New worktree session'); setRisk('clean'); setDialog(null); setNotice(`Session opened in ${branch}.`); }}/>;
  const branchControl = <CreateDialog key={`move-${dialog}`} opened={dialog === 'move'} setupError={state === 'move-error'} mode="move" sourceBranch={tree.removed ? 'main' : tree.branch} blocked={risk === 'running'} onOpen={() => setDialog('move')} onClose={() => setDialog(null)} target={<div className="branch-anchor"><BranchMenu tree={tree} onMerge={merge} onRemove={remove} onHere={newSessionHere} onMain={returnToMain} onMove={() => setDialog('move')}/></div>} onCreate={(branch, base) => { setTree({ ...tree, branch, base, removed: false, merged: false, sessions: 1 }); setDialog(null); setNotice(`Conversation moved to ${branch}. Tools now use this worktree.`); }}/>;
  return <div className="prototype"><div className="concept-bar"><span className="prototype-label">Mockup</span><Popover position="top-start" width={340} shadow="md"><Popover.Target><ActionIcon aria-label="Mockup review controls" color="gray" variant="subtle" size="sm"><IconAdjustmentsHorizontal size={15}/></ActionIcon></Popover.Target><Popover.Dropdown className="review-controls"><SegmentedControl aria-label="Mockup concept" data={concepts} value={concept} onChange={changeConcept} size="xs"/><Select label="Simulated Git state" size="xs" value={risk} onChange={value => setRisk(value as Risk)} data={[{ value: 'clean', label: 'Clean' }, { value: 'dirty', label: 'Uncommitted' }, { value: 'conflict', label: 'Merge conflict' }, { value: 'running', label: 'Agent working' }]} allowDeselect={false}/></Popover.Dropdown></Popover></div>
    <header className="app-header"><ActionIcon aria-label="Toggle existing session sidebar" color="gray" variant="subtle" onClick={() => setSidebar(!sidebar)}><IconLayoutSidebar size={18}/></ActionIcon><span className="repository">pi-chat</span><IconChevronRight size={12} className="muted"/>{concept === 'menu' ? branchControl : <span className="header-branch">{tree.removed ? 'main' : tree.branch}</span>}<span className="spacer"/><span className="ready-label">{risk === 'running' ? 'Working' : 'Ready'}</span>{creationControl}{concept === 'panel' && <ActionIcon aria-label="Toggle worktree panel" variant={panel ? 'light' : 'subtle'} color="gray" onClick={() => setPanel(!panel)}><IconLayoutSidebarRight size={18}/></ActionIcon>}</header>
    <div className="app-body">{sidebar && <aside className="session-sidebar"><div className="sidebar-label">Now</div><UnstyledButton className="existing-session" onClick={() => { setSessionKey(value => value + 1); setTree(initialTree); setSessionTitle(initialTree.title); setRisk('clean'); setNotice(''); }}><small>pi-chat</small><span>feat/quick-open</span></UnstyledButton></aside>}
      <main className="workspace">{concept === 'bar' && <ActionBar tree={tree} onCreate={create} onMerge={merge} onRemove={remove}/>}<Conversation key={sessionKey} tree={tree} sessionTitle={sessionTitle} notice={notice} onDismiss={() => setNotice('')}/></main>
      {concept === 'panel' && panel && <WorktreePanel tree={tree} risk={risk} onCreate={create} onMerge={merge} onRemove={remove} onClose={() => setPanel(false)}/>}
    </div>
    <MergeDialog key={`merge-${dialog}-${risk}`} opened={dialog === 'merge'} tree={tree} risk={risk} onClose={() => setDialog(null)} onMerge={cleanup => { setTree({ ...tree, merged: true, removed: cleanup }); setDialog(null); setNotice(cleanup ? `Merged into ${tree.base}. Worktree removed; branch and saved conversations kept. Now in main checkout.` : `Merged into ${tree.base}. Worktree kept.`); }}/>
    <RemoveDialog key={`remove-${dialog}-${risk}`} opened={dialog === 'remove'} tree={tree} risk={risk} onClose={() => setDialog(null)} onRemove={() => { setTree({ ...tree, removed: true }); setRisk('clean'); setDialog(null); setNotice('Worktree removed. Branch and saved conversations kept. Now in main checkout.'); }}/>
  </div>;
}
