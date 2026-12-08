import { useState } from 'react';
import { ActionIcon, Button, Checkbox, Loader, Modal, Popover, Select, TextInput } from '@mantine/core';
import { IconArrowRight, IconGitBranch, IconPlus, IconX } from '@tabler/icons-react';

export type Worktree = { branch: string; base: string; merged: boolean; removed: boolean; title: string; prompt: string; sessions: number };
export type Risk = 'clean' | 'dirty' | 'conflict' | 'running';
export type Dialog = 'create' | 'merge' | 'remove' | null;

export function CreateDialog({ opened, setupError, onOpen, onClose, onCreate }: { opened: boolean; setupError: boolean; onOpen(): void; onClose(): void; onCreate(branch: string, base: string): void }) {
  const [branch, setBranch] = useState('feat/keyboard-navigation');
  const [base, setBase] = useState<string | null>('main');
  const [step, setStep] = useState<'form' | 'creating' | 'error'>(setupError ? 'error' : 'form');
  const create = async () => {
    setStep('creating');
    await new Promise(resolve => setTimeout(resolve, 700));
    if (setupError && step !== 'error') { setStep('error'); return; }
    onCreate(branch.trim(), base!);
    setStep('form');
  };
  return <Popover opened={opened} onChange={open => { if (!open && step !== 'creating') onClose(); }} position="bottom-end" width={320} shadow="md" trapFocus returnFocus closeOnClickOutside={step !== 'creating'} closeOnEscape={step !== 'creating'}>
    <Popover.Target><ActionIcon aria-label="New worktree session" variant="subtle" color="gray" onClick={() => { if (step === 'creating') return; if (opened) onClose(); else onOpen(); }}><IconPlus size={18}/></ActionIcon></Popover.Target>
    <Popover.Dropdown className="create-popover" role="dialog" aria-label="New worktree">
      <div className="create-heading"><span>New worktree</span>{step !== 'creating' && <ActionIcon size="xs" aria-label="Close creation" color="gray" variant="subtle" onClick={onClose}><IconX size={14}/></ActionIcon>}</div>
      {step === 'creating' ? <div className="inline-progress"><Loader size={14} color="gray"/><span>Preparing session…</span></div> : <form className="quick-create-form" onSubmit={event => { event.preventDefault(); if (branch.trim() && base) void create(); }}>
        <TextInput autoFocus aria-label="Branch name" placeholder="Branch name" size="xs" value={branch} onChange={event => setBranch(event.currentTarget.value)} required pattern="[A-Za-z0-9][A-Za-z0-9_/-]*"/>
        {step === 'error' && <div className="warning">Setup failed. Worktree kept; session not opened.</div>}
        <div className="create-bottom"><IconGitBranch size={13}/><span>From</span><Select aria-label="Base branch" className="base-picker" size="xs" value={base} onChange={setBase} data={['main', 'develop']} allowDeselect={false} comboboxProps={{ withinPortal: false }}/><Button type="submit" size="compact-xs" color="gray" disabled={!branch.trim() || !base}>{step === 'error' ? 'Retry setup' : 'Create'}</Button></div>
      </form>}
    </Popover.Dropdown>
  </Popover>;
}
function MergeRoute({ tree }: { tree: Worktree }) {
  return <div className="merge-route"><IconGitBranch size={14}/><code>{tree.branch}</code><IconArrowRight size={14}/><code>{tree.base}</code></div>;
}
export function MergeDialog({ opened, tree, risk, onClose, onMerge }: { opened: boolean; tree: Worktree; risk: Risk; onClose(): void; onMerge(remove: boolean): void }) {
  const [remove, setRemove] = useState(false);
  const [conflicted, setConflicted] = useState(false);
  const blocked = risk === 'dirty' || risk === 'running';
  return <Modal opened={opened} onClose={onClose} title="Merge worktree" centered size="sm">
    <div className="dialog-form"><MergeRoute tree={tree}/><div className="merge-summary"><span>3 commits</span><span>8 files</span></div>
      {risk === 'dirty' && <div className="warning">Commit or discard changes first. Both checkouts must be clean.</div>}
      {risk === 'running' && <div className="warning">All sessions must be idle before merging.</div>}
      {conflicted && <div className="warning"><strong>Conflict in src/quick-open.tsx</strong><p>Merge aborted. Target unchanged; worktree kept. Resolve in the worktree, then retry.</p></div>}
      <Checkbox label="Remove worktree after merging" checked={remove} onChange={event => setRemove(event.currentTarget.checked)} size="xs" disabled={blocked}/>
      {remove && <p className="consequence">Closes {tree.sessions} idle {tree.sessions === 1 ? 'session' : 'sessions'} and returns to main. Branch and conversations kept.</p>}
      <div className="dialog-footer"><Button size="xs" color="gray" disabled={blocked || conflicted} onClick={() => risk === 'conflict' ? setConflicted(true) : onMerge(remove)}>{remove ? 'Merge & remove' : 'Merge'}</Button></div>
    </div>
  </Modal>;
}
export function RemoveDialog({ opened, tree, risk, onClose, onRemove }: { opened: boolean; tree: Worktree; risk: Risk; onClose(): void; onRemove(): void }) {
  const [discard, setDiscard] = useState(false);
  return <Modal opened={opened} onClose={onClose} title="Remove worktree" centered size="sm"><div className="dialog-form">
    <div className="remove-heading"><IconGitBranch size={14}/><code>{tree.branch}</code></div>
    {!tree.merged && <div className="warning">Not merged into {tree.base}.</div>}
    {risk === 'dirty' && <div className="warning"><strong>2 files have uncommitted changes.</strong><Checkbox color="red" size="xs" label="Permanently discard these changes" checked={discard} onChange={event => setDiscard(event.currentTarget.checked)}/></div>}
    {risk === 'running' && <div className="warning">All sessions must be idle before removal.</div>}
    <p className="consequence">Closes {tree.sessions} idle {tree.sessions === 1 ? 'session' : 'sessions'} and returns to main. Branch and conversations kept.</p>
    <div className="dialog-footer"><Button size="xs" color="red" variant="light" disabled={risk === 'running' || risk === 'dirty' && !discard} onClick={onRemove}>Remove</Button></div>
  </div></Modal>;
}
