import { useRef, useState } from "react";
import { ActionIcon, Menu, Popover, TextInput } from "@mantine/core";
import { IconDots, IconExternalLink, IconPlayerStop, IconReload, IconTrash, IconWorld } from "@tabler/icons-react";

export interface BrowserToolbarProps {
  url: string;
  onNavigate?(input: string): void;
  onReload(): void;
  onDelete(): void;
  managed: boolean;
  deleteDisabled: boolean;
}

export function BrowserToolbar({ url, onNavigate, onReload, onDelete, managed, deleteDisabled }: BrowserToolbarProps) {
  const actions = useRef<HTMLButtonElement>(null);
  const [opened, setOpened] = useState(false);
  const [address, setAddress] = useState(url);
  const [error, setError] = useState<string>();
  const closeEditor = () => { setOpened(false); actions.current?.focus(); };
  return <Popover opened={opened} onChange={setOpened} position="bottom-end" width={320} trapFocus closeOnEscape={false}>
    <Popover.Target>
      <span className="inline-flex">
        <Menu position="bottom-end" width={194} transitionProps={{ duration: 0 }}>
          <Menu.Target><ActionIcon ref={actions} variant="subtle" color="gray" size={28} aria-label="Preview actions"><IconDots size={17}/></ActionIcon></Menu.Target>
          <Menu.Dropdown>
            <Menu.Item leftSection={<IconReload size={15}/>} onClick={onReload}>Reload</Menu.Item>
            {onNavigate && <Menu.Item leftSection={<IconWorld size={15}/>} onClick={() => { setAddress(url); setError(undefined); setOpened(true); }}>Edit URL…</Menu.Item>}
            <Menu.Item component="a" href={url} target="_blank" rel="noopener noreferrer" leftSection={<IconExternalLink size={15}/>}>Open externally</Menu.Item>
            <Menu.Divider/>
            <Menu.Item color="red" disabled={deleteDisabled} onClick={onDelete} leftSection={managed ? <IconPlayerStop size={15}/> : <IconTrash size={15}/> }>
              {managed ? "Stop preview" : "Remove preview"}
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </span>
    </Popover.Target>
    {onNavigate && <Popover.Dropdown p={8} maw="calc(100vw - 16px)">
      <form aria-label="Preview navigation" onKeyDown={event => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        closeEditor();
      }} onSubmit={event => {
        event.preventDefault();
        try { onNavigate(address); closeEditor(); }
        catch (failure) { setError((failure as Error).message); }
      }}>
        <TextInput data-autofocus aria-label="Preview URL" placeholder="http://localhost:5173" value={address}
          onChange={event => { setAddress(event.currentTarget.value); setError(undefined); }}
          onFocus={event => event.currentTarget.select()} error={error} autoComplete="off" spellCheck={false} size="xs"/>
      </form>
    </Popover.Dropdown>}
  </Popover>;
}
