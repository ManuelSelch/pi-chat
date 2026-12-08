import { useState } from 'react';
import { ActionIcon, Badge, Button, Menu, SegmentedControl, Select, UnstyledButton } from '@mantine/core';
import { IconArrowUp, IconCheck, IconChevronDown, IconChevronRight, IconGitBranch, IconGitMerge, IconLayoutSidebar, IconLayoutSidebarRight, IconMessagePlus, IconPlus, IconTrash, IconX } from '@tabler/icons-react';
import { CreateDialog, MergeDialog, RemoveDialog, type Dialog, type Risk, type Worktree } from './LifecycleDialogs';

type Concept = 'menu' | 'bar' | 'panel';
const concepts = [{ value: 'menu', label: '01 Header menu' }, { value: 'bar', label: '02 Action bar' }, { value: 'panel', label: '03 Side panel' }];
const initialTree: Worktree = { branch: 'feat/quick-open', base: 'main', title: 'Improve quick open', sessions: 2, merged: false, removed: false, prompt: 'Add keyboard navigation to quick open and keep focus in the composer.' };

function QuickCreate({ onCreate, onHere, onMain }: { onCreate(): void; onHere(): void; onMain(): void }) {
  return <Menu position="bottom-end" width={245}><Menu.Target><ActionIcon aria-label="New session options" color="gray" variant="subtle"><IconPlus size={19}/></ActionIcon></Menu.Target><Menu.Dropdown>
    <Menu.Item leftSection={<IconGitBranch size={16}/>} onClick={onCreate}>New worktree session</Menu.Item><Menu.Item leftSection={<IconMessagePlus size={16}/>} onClick={onHere}>New session here</Menu.Item><Menu.Item onClick={onMain}>New session in main checkout</Menu.Item>
  </Menu.Dropdown></Menu>;
}
function BranchMenu({ tree, onMerge, onRemove, onCreate }: { tree: Worktree; onMerge(): void; onRemove(): void; onCreate(): void }) {
  return <Menu position="bottom-start" width={260}><Menu.Target><UnstyledButton className="branch-menu"><IconGitBranch size={14}/><span>{tree.removed ? 'main' : tree.branch}</span><IconChevronDown size={12}/></UnstyledButton></Menu.Target><Menu.Dropdown><Menu.Label>Worktree</Menu.Label>
    <Menu.Item leftSection={<IconGitBranch size={15}/>} onClick={onCreate}>New worktree session</Menu.Item>
    <Menu.Item leftSection={<IconGitMerge size={15}/>} disabled={tree.removed || tree.merged} onClick={onMerge}>Merge into {tree.base}</Menu.Item><Menu.Divider/>
    <Menu.Item leftSection={<IconTrash size={15}/>} color="red" disabled={tree.removed} onClick={onRemove}>Remove worktree</Menu.Item>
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
  return <div className="chat-column">{notice && <div className="notice" role="status"><IconCheck size={15}/><span>{notice}</span><ActionIcon aria-label="Dismiss status" size="sm" variant="subtle" color="gray" onClick={onDismiss}><IconX size={14}/></ActionIcon></div>}
    <div className="transcript"><div className="session-caption">{tree.removed ? 'Main checkout' : sessionTitle}</div>
      {tree.removed || !tree.prompt ? <div className="empty-chat"><IconMessagePlus size={28} stroke={1.3}/><h1>{tree.removed ? 'Ready for the next task' : 'New session'}</h1></div> : <><div className="user-message">{tree.prompt}</div><div className="assistant-message"><div className="speaker">Pi</div>{tree.branch === 'feat/quick-open' ? <><p>Keyboard navigation is implemented. Arrow keys move through results, Enter opens the selection, and Escape returns focus to the composer.</p><div className="tool-summary"><IconCheck size={13}/>8 files changed <span>3 commits</span></div><p>The worktree is ready to merge into <code>{tree.base}</code>.</p></> : <p>The session is open in <code>{tree.branch}</code>. This is a mockup; no agent or setup script has run.</p>}</div></>}
      {sent && <><div className="user-message">{sent}</div><p className="muted">Mockup only. No message was sent to an agent.</p></>}
    </div><div className="composer-area"><form className="composer" onSubmit={event => { event.preventDefault(); if (!message.trim()) return; setSent(message); setMessage(''); }}><textarea aria-label="Message Pi" placeholder="Message Pi…" value={message} onChange={event => setMessage(event.currentTarget.value)}/><div className="composer-controls"><span>Claude Sonnet 4.6</span><IconChevronDown size={11}/><span className="thinking">Thinking: medium</span><ActionIcon aria-label="Send simulated message" color="gray" variant="light" type="submit" disabled={!message.trim()}><IconArrowUp size={16}/></ActionIcon></div></form><div className="execution-path"><IconGitBranch size={12}/><code>{tree.removed ? '~/projects/pi-chat' : `~/.worktrees/pi-chat/${tree.branch.replaceAll('/', '-')}`}</code></div></div>
  </div>;
}
export function LifecycleMockup() {
  const params = new URLSearchParams(location.search);
  const initialConcept = params.get('concept');
  const state = params.get('state');
  const [concept, setConcept] = useState<Concept>(initialConcept === 'bar' || initialConcept === 'panel' ? initialConcept : 'menu');
  const [risk, setRisk] = useState<Risk>(state === 'dirty' || state === 'conflict' || state === 'running' ? state : 'clean');
  const [tree, setTree] = useState<Worktree>({ ...initialTree, merged: state === 'merged' });
  const [dialog, setDialog] = useState<Dialog>(state === 'create' || state === 'setup-error' ? 'create' : state === 'remove' ? 'remove' : state === 'merge' || state === 'dirty' || state === 'conflict' || state === 'running' ? 'merge' : null);
  const [sidebar, setSidebar] = useState(false);
  const [panel, setPanel] = useState(true);
  const [notice, setNotice] = useState('');
  const [sessionTitle, setSessionTitle] = useState('Improve quick open');
  const create = () => setDialog('create');
  const merge = () => setDialog('merge');
  const remove = () => setDialog('remove');
  const changeConcept = (value: string) => { setConcept(value as Concept); setPanel(true); const url = new URL(location.href); url.searchParams.set('concept', value); history.replaceState(null, '', url); };
  const returnToMain = () => { setTree({ ...tree, removed: true }); setSessionTitle('New session'); setNotice('Main checkout session opened. Worktree kept.'); };
  return <div className="prototype"><div className="concept-bar"><span className="prototype-label">Worktree lifecycle <Badge size="xs" color="gray" variant="outline">Mockup</Badge></span><SegmentedControl aria-label="Mockup concept" data={concepts} value={concept} onChange={changeConcept} size="xs"/><Select aria-label="Simulated Git state" size="xs" value={risk} onChange={value => setRisk(value as Risk)} data={[{ value: 'clean', label: 'Clean' }, { value: 'dirty', label: 'Uncommitted' }, { value: 'conflict', label: 'Merge conflict' }, { value: 'running', label: 'Agent working' }]} allowDeselect={false} w={150}/></div>
    <header className="app-header"><ActionIcon aria-label="Toggle existing session sidebar" color="gray" variant="subtle" onClick={() => setSidebar(!sidebar)}><IconLayoutSidebar size={18}/></ActionIcon><span className="repository">pi-chat</span><IconChevronRight size={12} className="muted"/>{concept === 'menu' ? <BranchMenu tree={tree} onMerge={merge} onRemove={remove} onCreate={create}/> : <span className="header-branch">{tree.removed ? 'main' : tree.branch}</span>}<span className="spacer"/><span className="ready-label">{risk === 'running' ? 'Working' : 'Ready'}</span><QuickCreate onCreate={create} onHere={() => { setTree({ ...tree, sessions: tree.sessions + 1 }); setSessionTitle('New session'); setNotice(`New session opened in ${tree.removed ? 'main' : tree.branch}. Same worktree.`); }} onMain={returnToMain}/>{concept === 'panel' && <ActionIcon aria-label="Toggle worktree panel" variant={panel ? 'light' : 'subtle'} color="gray" onClick={() => setPanel(!panel)}><IconLayoutSidebarRight size={18}/></ActionIcon>}</header>
    <div className="app-body">{sidebar && <aside className="session-sidebar"><div className="sidebar-label">Now</div><UnstyledButton className="existing-session" onClick={() => { setTree(initialTree); setSessionTitle(initialTree.title); setRisk('clean'); setNotice(''); }}><small>pi-chat</small><span>feat/quick-open</span></UnstyledButton></aside>}
      <main className="workspace">{concept === 'bar' && <ActionBar tree={tree} onCreate={create} onMerge={merge} onRemove={remove}/>}<Conversation key={`${tree.branch}-${tree.removed}-${sessionTitle}`} tree={tree} sessionTitle={sessionTitle} notice={notice} onDismiss={() => setNotice('')}/></main>
      {concept === 'panel' && panel && <WorktreePanel tree={tree} risk={risk} onCreate={create} onMerge={merge} onRemove={remove} onClose={() => setPanel(false)}/>}
    </div>
    <CreateDialog key={`create-${dialog}`} opened={dialog === 'create'} setupError={state === 'setup-error'} onClose={() => setDialog(null)} onCreate={(branch, base) => { setTree({ branch, base, merged: false, removed: false, prompt: '', title: 'New worktree session', sessions: 1 }); setSessionTitle('New worktree session'); setRisk('clean'); setDialog(null); setNotice(`Worktree created. Session opened in ${branch}.`); }}/>
    <MergeDialog key={`merge-${dialog}-${risk}`} opened={dialog === 'merge'} tree={tree} risk={risk} onClose={() => setDialog(null)} onMerge={cleanup => { setTree({ ...tree, merged: true, removed: cleanup }); setDialog(null); setNotice(cleanup ? `Merged into ${tree.base}. Worktree removed; branch and saved conversations kept. Now in main checkout.` : `Merged into ${tree.base}. Worktree kept.`); }}/>
    <RemoveDialog key={`remove-${dialog}-${risk}`} opened={dialog === 'remove'} tree={tree} risk={risk} onClose={() => setDialog(null)} onRemove={() => { setTree({ ...tree, removed: true }); setRisk('clean'); setDialog(null); setNotice('Worktree removed. Branch and saved conversations kept. Now in main checkout.'); }}/>
  </div>;
}
