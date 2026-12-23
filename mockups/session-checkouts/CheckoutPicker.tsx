import { Button, Popover, SegmentedControl, Select, TextInput } from '@mantine/core';
import { IconChevronDown, IconFolder, IconGitBranch } from '@tabler/icons-react';
import { projects, projectById, type ProjectId } from './model';

export type Destination = { project: ProjectId; mode: 'primary' | 'existing' | 'new'; existing: string; branch: string; base: string };
export function destinationFor(project: ProjectId, checkout?: string): Destination {
  const data = projectById(project);
  return { project, mode: checkout && checkout !== data.primary ? 'existing' : 'primary', existing: checkout && checkout !== data.primary ? checkout : data.worktrees[0], branch: '', base: data.primary };
}
export function checkoutFor(destination: Destination) {
  return destination.mode === 'new' ? destination.branch.trim() : destination.mode === 'existing' ? destination.existing : projectById(destination.project).primary;
}
export function CheckoutFields({ value, onChange, fixedProject = false, newOnly = false }: { value: Destination; onChange(value: Destination): void; fixedProject?: boolean; newOnly?: boolean }) {
  const project = projectById(value.project);
  return <div className="checkout-fields" data-element="Checkout fields">
    {!fixedProject && <Select label="Project" size="sm" allowDeselect={false} leftSection={<IconFolder size={15}/>} data={projects.map(item => ({ value: item.id, label: item.name }))}
      value={value.project} onChange={id => { if (id) onChange(destinationFor(id as ProjectId)); }}/>}
    {!newOnly && <SegmentedControl size="xs" fullWidth aria-label="Checkout type" value={value.mode} onChange={mode => onChange({ ...value, mode: mode as Destination['mode'] })}
      data={[{ value: 'primary', label: 'Primary checkout' }, { value: 'existing', label: 'Existing worktree' }, { value: 'new', label: 'New worktree' }]}/>}
    {value.mode === 'primary' && <div className="checkout-context"><IconGitBranch size={15}/> {project.primary}</div>}
    {value.mode === 'existing' && <Select size="sm" label="Worktree" allowDeselect={false} data={[...new Set([...project.worktrees, value.existing])]} value={value.existing} onChange={existing => { if (existing) onChange({ ...value, existing }); }}/>}
    {value.mode === 'new' && <div className="branch-fields">
      <TextInput size="sm" label="Branch" placeholder="feat/my-change" value={value.branch} onChange={event => onChange({ ...value, branch: event.currentTarget.value })}/>
      <Select size="sm" label="From" allowDeselect={false} data={[...new Set([project.primary, ...project.worktrees, value.base])]} value={value.base} onChange={base => { if (base) onChange({ ...value, base }); }}/>
    </div>}
  </div>;
}

export function InlineCheckout({ value, onChange }: { value: Destination; onChange(value: Destination): void }) {
  const [label, branch] = [projectById(value.project).name, checkoutFor(value)];
  return <Popover position="top-start" shadow="md" width="min(420px, calc(100vw - 32px))" withinPortal={false}>
    <Popover.Target><Button type="button" className="destination-chip" variant="subtle" color="gray" size="compact-sm" leftSection={<IconGitBranch size={15}/>} rightSection={<IconChevronDown size={13}/>} data-element="Composer checkout picker">
      {label} / {branch || 'New worktree'}
    </Button></Popover.Target>
    <Popover.Dropdown><CheckoutFields value={value} onChange={onChange}/></Popover.Dropdown>
  </Popover>;
}
