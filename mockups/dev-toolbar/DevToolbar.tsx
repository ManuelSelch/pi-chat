import { useState, type ReactNode } from 'react';
import { ActionIcon, Badge, Checkbox, Menu, Popover, Select } from '@mantine/core';
import { IconAdjustmentsHorizontal, IconArchive, IconArrowLeft, IconCheck, IconBrowser, IconLayout, IconPin, IconPlayerPlay, IconTool, IconX } from '@tabler/icons-react';
import { getPageLists, mockupPages } from './pages';
import type { Selection } from './registry';

type Panel = 'pages' | 'variants' | 'states' | 'options';
function MenuAction({ label, icon, opened, onChange, children }: { label: string; icon: ReactNode; opened: boolean; onChange(open: boolean): void; children: ReactNode }) {
  return <Menu opened={opened} onChange={onChange} position="top-end" width={210} shadow="md" zIndex={100000}>
    <Menu.Target><ActionIcon size={34} radius="xl" variant={opened ? 'light' : 'subtle'} color="gray" aria-label={label}>{icon}</ActionIcon></Menu.Target>
    <Menu.Dropdown className="dev-menu">{children}</Menu.Dropdown>
  </Menu>;
}
export function DevToolbar({ selection, opened, onToggle, onPage, onChange }: {
  selection: Selection; opened: boolean; onToggle(): void; onPage(id: string): void; onChange(next: Selection): void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const pages = getPageLists();
  const page = mockupPages.find(item => item.id === selection.page)!;
  const approvedOptionsMatch = Object.entries(page.approvedOptions ?? {}).every(([id, value]) => selection.options[id] === value);
  const isOpen = (id: Panel) => opened && panel === id;
  const togglePanel = (id: Panel) => (open: boolean) => setPanel(open ? id : null);
  const selected = (value: string, current: string) => value === current ? <IconCheck size={13}/> : null;
  return <aside className="dev-dock" aria-label="Mockup developer toolbar">
    <div className="dev-pill" data-open={opened}>
      <div className="dev-tools" inert={!opened} aria-hidden={!opened}><div>
        <MenuAction label="Pages" icon={<IconBrowser size={18}/>} opened={isOpen('pages')} onChange={open => { setShowArchive(false); togglePanel('pages')(open); }}>
          <Menu.Label>{showArchive ? 'Archive' : 'Pages'}</Menu.Label>
          {pages.archived.length > 0 && <Menu.Item closeMenuOnClick={false} onClick={() => setShowArchive(!showArchive)}
            leftSection={showArchive ? <IconArrowLeft size={14}/> : <IconArchive size={14}/>}>
            {showArchive ? 'Back to Pages' : `Archive (${pages.archived.length})`}
          </Menu.Item>}
          {(showArchive ? pages.archived : pages.visible).map(item => (
            <Menu.Item key={item.id} rightSection={selected(item.id, selection.page)} onClick={() => onPage(item.id)}
              leftSection={item.pinned ? <IconPin size={14} role="img" aria-label="Pinned"/> : undefined}>
              <div className="dev-menu-entry"><span>{item.label}</span>{item.status === 'superseded' && <small>Superseded</small>}</div>
            </Menu.Item>
          ))}
        </MenuAction>
        <MenuAction label="Variants" icon={<IconLayout size={18}/>} opened={isOpen('variants')} onChange={togglePanel('variants')}>
          <Menu.Label>Variants / r{page.revision}</Menu.Label>
          {page.variants.map(variant => <Menu.Item key={variant.value} rightSection={selected(variant.value, selection.variant)} onClick={() => onChange({ ...selection, variant: variant.value })}><div className="dev-variant-label"><span>{variant.label}</span>{page.status === 'approved' && approvedOptionsMatch && (page.approvedVariant === variant.value || page.approvedVariants?.includes(variant.value)) && <Badge size="xs" color="teal" variant="light">Approved</Badge>}</div></Menu.Item>)}
        </MenuAction>
        <MenuAction label="States" icon={<IconPlayerPlay size={18}/>} opened={isOpen('states')} onChange={togglePanel('states')}>
          <Menu.Label>States</Menu.Label>
          {page.states.map(state => <Menu.Item key={state.value} rightSection={selected(state.value, selection.state)} onClick={() => onChange({ ...selection, state: state.value })}>{state.label}</Menu.Item>)}
        </MenuAction>
        <Popover opened={isOpen('options')} onChange={togglePanel('options')} position="top-end" width={210} shadow="md" zIndex={100000}>
          <Popover.Target><ActionIcon size={34} radius="xl" variant={isOpen('options') ? 'light' : 'subtle'} color="gray" aria-label="Options" onClick={() => setPanel(panel === 'options' ? null : 'options')}><IconAdjustmentsHorizontal size={18}/></ActionIcon></Popover.Target>
          <Popover.Dropdown className="dev-options" role="dialog" aria-label="Mockup options">
            {(page.options ?? []).map(option => <div className="dev-option-row" key={option.id}><span>{option.label}</span><Select aria-label={option.label} data={option.choices} value={selection.options[option.id]} onChange={value => { if (value) onChange({ ...selection, options: { ...selection.options, [option.id]: value } }); }} allowDeselect={false} size="xs" classNames={{ dropdown: 'dev-select-menu' }} comboboxProps={{ withinPortal: false, position: 'top-end', width: 180 }}/></div>) }
            {page.toggles.map(toggle => <Checkbox key={toggle.id} size="xs" label={toggle.label} checked={selection.toggles[toggle.id]} onChange={event => onChange({ ...selection, toggles: { ...selection.toggles, [toggle.id]: event.currentTarget.checked } })}/>)}
          </Popover.Dropdown>
        </Popover>
        <span className="dev-divider"/>
      </div></div>
      <ActionIcon className="dev-toggle" size={44} radius="xl" variant="transparent" color="gray" aria-label={opened ? 'Close dev toolbar' : 'Open dev toolbar'} aria-expanded={opened} onClick={() => { setPanel(null); setShowArchive(false); onToggle(); }}>{opened ? <IconX size={18}/> : <IconTool size={20}/>}</ActionIcon>
    </div>
  </aside>;
}
