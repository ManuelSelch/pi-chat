import { useRef, useState } from "react";
import { ActionIcon, Popover, TextInput } from "@mantine/core";
import { IconReload, IconWorld } from "@tabler/icons-react";
import type { PreviewState } from "../stores/BrowserProvider.js";

export interface BrowserToolbarProps {
  preview: PreviewState;
  onAddressChange(address: string): void;
  onNavigate(): boolean;
  onReload(): void;
}

export function BrowserToolbar({ preview, onAddressChange, onNavigate, onReload }: BrowserToolbarProps) {
  const [opened, setOpened] = useState(false);
  const original = useRef(preview.address);
  const changeOpened = (value: boolean) => {
    if (value) original.current = preview.address;
    else onAddressChange(original.current);
    setOpened(value);
  };
  return <div role="group" aria-label="Preview controls" className="flex items-center gap-0.5">
    <Popover opened={opened} onChange={changeOpened} position="bottom-end" width={320} trapFocus returnFocus>
      <Popover.Target>
        <ActionIcon variant="subtle" color="gray" size={28} aria-label="Edit preview URL" onClick={() => changeOpened(!opened)}><IconWorld size={16}/></ActionIcon>
      </Popover.Target>
      <Popover.Dropdown p={8} maw="calc(100vw - 16px)">
        <form aria-label="Preview navigation" onSubmit={event => { event.preventDefault(); if (onNavigate()) setOpened(false); }}>
          <TextInput data-autofocus aria-label="Preview URL" placeholder="http://localhost:5173" value={preview.address}
            onChange={event => onAddressChange(event.currentTarget.value)}
            onFocus={event => event.currentTarget.select()} error={preview.error}
            autoComplete="off" spellCheck={false} size="xs" />
        </form>
      </Popover.Dropdown>
    </Popover>
    <ActionIcon variant="subtle" color="gray" size={28} aria-label="Reload preview" disabled={!preview.url} onClick={onReload}><IconReload size={16}/></ActionIcon>
  </div>;
}
