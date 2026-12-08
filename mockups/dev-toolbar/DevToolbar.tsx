import { ActionIcon, Badge, Checkbox, Select } from '@mantine/core';
import { IconLayersIntersect, IconReload, IconTool, IconX } from '@tabler/icons-react';
import { mockupPages, type Selection } from './registry';

export function DevToolbar({ selection, opened, onToggle, onPage, onChange, onReset }: {
  selection: Selection; opened: boolean; onToggle(): void; onPage(id: string): void; onChange(next: Selection): void; onReset(): void;
}) {
  const page = mockupPages.find(item => item.id === selection.page)!;
  const status = page.status === 'superseded' ? 'Superseded' : page.approvedVariant === selection.variant ? 'Approved' : 'Alternative';
  return <aside className="dev-dock" aria-label="Mockup developer toolbar">
    {opened && <section className="dev-panel" aria-label="Mockup controls">
      <div className="dev-panel-heading"><span>Mockups</span><Badge size="xs" color={status === 'Approved' ? 'teal' : 'gray'} variant="light">{status} / r{page.revision}</Badge></div>
      <Select label="Page" value={selection.page} data={mockupPages.map(item => ({ value: item.id, label: `${item.label}${item.status === 'superseded' ? ' (superseded)' : ''}` }))} onChange={value => { if (value) onPage(value); }} allowDeselect={false} size="xs" comboboxProps={{ withinPortal: false }}/>
      <Select label="Variant" value={selection.variant} data={page.variants} onChange={value => { if (value) onChange({ ...selection, variant: value }); }} allowDeselect={false} size="xs" comboboxProps={{ withinPortal: false }}/>
      <Select label="State" value={selection.state} data={page.states} onChange={value => { if (value) onChange({ ...selection, state: value }); }} allowDeselect={false} size="xs" comboboxProps={{ withinPortal: false }}/>
      {(page.options ?? []).map(option => <Select key={option.id} label={option.label} data={option.choices} value={selection.options[option.id]} onChange={value => { if (value) onChange({ ...selection, options: { ...selection.options, [option.id]: value } }); }} allowDeselect={false} size="xs" comboboxProps={{ withinPortal: false }}/>) }
      <div className="dev-toggles">{page.toggles.map(toggle => <Checkbox key={toggle.id} size="xs" label={toggle.label} checked={selection.toggles[toggle.id]} onChange={event => onChange({ ...selection, toggles: { ...selection.toggles, [toggle.id]: event.currentTarget.checked } })}/>)}</div>
    </section>}
    <div className="dev-pill" data-open={opened}>
      <div className="dev-tools" inert={!opened} aria-hidden={!opened}><div>
        <IconLayersIntersect size={16}/><span className="dev-page-name">{page.label}</span>
        <ActionIcon size={34} radius="xl" variant="subtle" color="gray" aria-label="Reset current mockup" onClick={onReset}><IconReload size={17}/></ActionIcon><span className="dev-divider"/>
      </div></div>
      <ActionIcon className="dev-toggle" size={44} radius="xl" variant="transparent" color="gray" aria-label={opened ? 'Close dev toolbar' : 'Open dev toolbar'} aria-expanded={opened} onClick={onToggle}>{opened ? <IconX size={18}/> : <IconTool size={20}/>}</ActionIcon>
    </div>
  </aside>;
}
