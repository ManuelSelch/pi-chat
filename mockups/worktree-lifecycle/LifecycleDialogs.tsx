import { useState } from 'react';
import { Button, Checkbox, Loader, Modal, Select, Textarea, TextInput } from '@mantine/core';
import { IconArrowRight, IconCheck, IconGitBranch, IconGitMerge, IconTrash } from '@tabler/icons-react';

export type Worktree = { branch: string; base: string; merged: boolean; removed: boolean; title: string; prompt: string; sessions: number };
export type Risk = 'clean' | 'dirty' | 'conflict' | 'running';
export type Dialog = 'create' | 'merge' | 'remove' | null;

export function CreateDialog({ opened, setupError, onClose, onCreate }: { opened: boolean; setupError: boolean; onClose(): void; onCreate(branch: string, base: string, prompt: string): void }) {
  const [branch, setBranch] = useState('feat/keyboard-navigation');
  const [base, setBase] = useState<string | null>('main');
  const [prompt, setPrompt] = useState('Add keyboard navigation to the quick switcher.');
  const [step, setStep] = useState<'form' | 'creating' | 'error'>(setupError ? 'error' : 'form');
  const create = async () => {
    setStep('creating');
    await new Promise(resolve => setTimeout(resolve, 700));
    if (setupError && step !== 'error') { setStep('error'); return; }
    onCreate(branch.trim(), base!, prompt.trim());
    setStep('form');
  };
  return <Modal opened={opened} onClose={onClose} title="New worktree session" centered size="md" closeOnClickOutside={step !== 'creating'} withCloseButton={step !== 'creating'} closeOnEscape={step !== 'creating'}>
    {step === 'creating' ? <div className="progress-state"><Loader color="gray" size="sm"/><strong>Creating worktree and preparing session…</strong><code>{branch}</code></div> : <form className="dialog-form" onSubmit={event => { event.preventDefault(); if (branch.trim() && base) void create(); }}>
      <div className="field-pair"><TextInput autoFocus label="Branch" value={branch} onChange={event => setBranch(event.currentTarget.value)} required pattern="[A-Za-z0-9][A-Za-z0-9_/-]*"/><Select label="From" value={base} onChange={setBase} data={['main', 'develop']} allowDeselect={false}/></div>
      <Textarea label="First message" autosize minRows={3} value={prompt} onChange={event => setPrompt(event.currentTarget.value)} placeholder="What should Pi work on?"/>
      <div className="destination"><IconGitBranch size={14}/><code>~/.worktrees/pi-chat/{branch.replaceAll('/', '-')}</code></div>
      {step === 'error' && <div className="warning"><strong>Project setup failed.</strong><p>Worktree kept. Your message has not been sent.</p></div>}
      <div className="dialog-footer"><Button variant="subtle" color="gray" onClick={onClose}>Cancel</Button><Button type="submit" color="gray" disabled={!branch.trim() || !base}>{step === 'error' ? 'Retry setup & start' : prompt.trim() ? 'Create & start' : 'Create & open'}</Button></div>
    </form>}
  </Modal>;
}
function MergeRoute({ tree }: { tree: Worktree }) {
  return <div className="merge-route"><div><IconGitBranch size={16}/><code>{tree.branch}</code></div><IconArrowRight size={17}/><div><IconGitBranch size={16}/><code>{tree.base}</code></div></div>;
}
export function MergeDialog({ opened, tree, risk, onClose, onMerge }: { opened: boolean; tree: Worktree; risk: Risk; onClose(): void; onMerge(remove: boolean): void }) {
  const [remove, setRemove] = useState(false);
  const [conflicted, setConflicted] = useState(false);
  const blocked = risk === 'dirty' || risk === 'running';
  return <Modal opened={opened} onClose={onClose} title="Merge worktree" centered size="md">
    <div className="dialog-form"><MergeRoute tree={tree}/><div className="merge-summary"><span>3 commits</span><span>8 files</span><span className="additions">+142</span><span className="deletions">−28</span></div>
      <div className="target-check"><IconCheck size={14}/><span>Target checkout: ~/projects/pi-chat</span></div>
      {risk === 'dirty' && <div className="warning"><strong>Uncommitted changes</strong><p>Commit or discard changes before merging. Both checkouts must be clean.</p></div>}
      {risk === 'running' && <div className="warning"><strong>A session is still working</strong><p>Stop it or wait for it to finish before merging.</p></div>}
      {conflicted && <div className="warning"><strong>Merge conflict in src/quick-open.tsx</strong><p>Merge aborted. Target unchanged; worktree kept. Resolve in the worktree, then try again.</p></div>}
      <Checkbox label="Remove worktree after merging" checked={remove} onChange={event => setRemove(event.currentTarget.checked)} size="xs" disabled={blocked}/>
      {remove && <p className="muted">Closes {tree.sessions} idle {tree.sessions === 1 ? 'session' : 'sessions'} and returns to main. Branch and conversations kept.</p>}
      <div className="dialog-footer"><Button variant="subtle" color="gray" onClick={onClose}>Cancel</Button><Button color="gray" leftSection={<IconGitMerge size={15}/>} disabled={blocked || conflicted} onClick={() => risk === 'conflict' ? setConflicted(true) : onMerge(remove)}>{remove ? 'Merge & remove' : 'Merge'}</Button></div>
    </div>
  </Modal>;
}
export function RemoveDialog({ opened, tree, risk, onClose, onRemove }: { opened: boolean; tree: Worktree; risk: Risk; onClose(): void; onRemove(): void }) {
  const [discard, setDiscard] = useState(false);
  return <Modal opened={opened} onClose={onClose} title="Remove worktree" centered size="sm"><div className="dialog-form">
    <div className="remove-heading"><IconTrash size={20}/><code>{tree.branch}</code></div>
    {!tree.merged && <div className="warning">Not merged into {tree.base}.</div>}
    {risk === 'dirty' && <div className="warning"><strong>2 files have uncommitted changes.</strong><Checkbox color="red" size="xs" label="Permanently discard these changes" checked={discard} onChange={event => setDiscard(event.currentTarget.checked)}/></div>}
    {risk === 'running' && <div className="warning">All sessions must be idle before removal.</div>}
    <p className="muted">Closes {tree.sessions} idle {tree.sessions === 1 ? 'session' : 'sessions'} and returns to main. Branch and conversations kept.</p>
    <div className="dialog-footer"><Button color="gray" variant="subtle" onClick={onClose}>Cancel</Button><Button color="red" variant="light" disabled={risk === 'running' || risk === 'dirty' && !discard} onClick={onRemove}>Remove worktree</Button></div>
  </div></Modal>;
}
