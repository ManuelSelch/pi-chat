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
  const [consent, setConsent] = useState(false);
  const [conflicted, setConflicted] = useState(false);
  const blocked = risk === 'dirty' || risk === 'running';
  return <Modal opened={opened} onClose={onClose} title="Merge worktree" centered size="md">
    <div className="dialog-form"><MergeRoute tree={tree}/><div className="merge-summary"><span>3 commits</span><span>8 files</span><span className="additions">+142</span><span className="deletions">−28</span></div>
      <div className="target-check"><IconCheck size={14}/><span>Target checkout: ~/projects/pi-chat</span></div>
      {risk === 'dirty' && <div className="warning"><strong>Uncommitted changes</strong><p>Commit or discard changes before merging. Both checkouts must be clean.</p></div>}
      {risk === 'running' && <div className="warning"><strong>A session is still working</strong><p>Stop it or wait for it to finish before merging.</p></div>}
      {conflicted && <div className="warning"><strong>Merge conflict in src/quick-open.tsx</strong><p>Merge aborted. Target unchanged; worktree kept. Resolve in the worktree, then try again.</p></div>}
      <Checkbox label="Remove worktree after merging" checked={remove} onChange={event => { setRemove(event.currentTarget.checked); setConsent(false); }} size="xs" disabled={blocked}/>
      {remove && <div className="cleanup-consent"><p>Removal closes {tree.sessions} idle {tree.sessions === 1 ? 'session' : 'sessions'} in this worktree and returns you to the main checkout. Saved conversations and branch are kept.</p><Checkbox label="Close these sessions and remove the worktree" size="xs" checked={consent} onChange={event => setConsent(event.currentTarget.checked)}/></div>}
      <div className="dialog-footer"><Button variant="subtle" color="gray" onClick={onClose}>Cancel</Button><Button color="gray" leftSection={<IconGitMerge size={15}/>} disabled={blocked || conflicted || remove && !consent} onClick={() => risk === 'conflict' ? setConflicted(true) : onMerge(remove)}>{remove ? 'Merge & remove' : 'Merge'}</Button></div>
    </div>
  </Modal>;
}
export function RemoveDialog({ opened, tree, risk, onClose, onRemove }: { opened: boolean; tree: Worktree; risk: Risk; onClose(): void; onRemove(): void }) {
  const [consent, setConsent] = useState(false);
  const [discard, setDiscard] = useState(false);
  return <Modal opened={opened} onClose={onClose} title="Remove worktree" centered size="md"><div className="dialog-form">
    <div className="remove-heading"><IconTrash size={20}/><code>{tree.branch}</code></div>
    {!tree.merged && <div className="warning"><strong>Not merged into {tree.base}</strong><p>Committed work remains on this branch. Removing the directory does not merge it.</p></div>}
    {risk === 'dirty' && <div className="warning"><strong>2 files have uncommitted changes</strong><p>These changes will be permanently discarded.</p><Checkbox color="red" size="xs" label="Discard uncommitted changes" checked={discard} onChange={event => setDiscard(event.currentTarget.checked)}/></div>}
    {risk === 'running' && <div className="warning"><strong>A session is still working</strong><p>Removal is blocked until it stops.</p></div>}
    <div className="removal-facts"><div><span>Directory</span><span>Removed</span></div><div><span>Local branch</span><span>Kept</span></div><div><span>Saved conversations</span><span>Kept</span></div></div>
    <Checkbox size="xs" label={`Close ${tree.sessions} idle ${tree.sessions === 1 ? 'session' : 'sessions'} and return to the main checkout`} checked={consent} disabled={risk === 'running'} onChange={event => setConsent(event.currentTarget.checked)}/>
    <div className="dialog-footer"><Button color="gray" variant="subtle" onClick={onClose}>Cancel</Button><Button color="red" variant="light" disabled={!consent || risk === 'running' || risk === 'dirty' && !discard} onClick={onRemove}>Remove worktree</Button></div>
  </div></Modal>;
}
