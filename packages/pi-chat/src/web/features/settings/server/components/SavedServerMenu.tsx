import { Alert, Box, Menu, Text, UnstyledButton } from "@mantine/core";
import { IconCheck, IconChevronDown, IconDeviceLaptop, IconPlus, IconServer } from "@tabler/icons-react";
import type { SavedServers } from "../lib/servers-store.js";
import styles from "./SavedServerMenu.module.css";

export interface ServerIdentity { name: string; remote: boolean }

export function ServerBadge({ server }: { server: ServerIdentity }) {
  const Icon = server.remote ? IconServer : IconDeviceLaptop;
  return <Box className={styles.badge} role="group" aria-label={`Execution server: ${server.name}`}>
    <Icon size={14} aria-hidden="true" /><Text component="span" size="xs" truncate>{server.name}</Text>
  </Box>;
}

export function SavedServerMenu({ servers, local, active, status, error, onSelect, onAdd }: {
  servers: SavedServers; local: ServerIdentity; active: ServerIdentity;
  status: "connected" | "connecting" | "disconnected";
  error?: string; onSelect(origin: string | null): void; onAdd(): void;
}) {
  function item(origin: string | null, label: string) {
    const selected = servers.selected === origin;
    const Icon = origin ? IconServer : IconDeviceLaptop;
    return <Menu.Item key={origin ?? "local"} leftSection={<Icon size={15} aria-hidden="true" />} aria-current={selected ? "true" : undefined}
      rightSection={selected ? <IconCheck size={13} aria-hidden="true" /> : undefined} onClick={() => onSelect(origin)}>{label}</Menu.Item>;
  }
  return <div>
    <Menu position="bottom-start" width={200} offset={4} shadow="sm" withinPortal={false} hideDetached={false}
      classNames={{ dropdown: styles.dropdown, item: styles.item, itemSection: styles.icon, divider: styles.divider }}>
      <Menu.Target><UnstyledButton className={styles.trigger} aria-label={`Switch server, ${active.name}, ${status}`}>
        <span className={styles.dot} data-status={status} aria-hidden="true" /><Text component="span" size="sm" fw={600} truncate>{active.name}</Text><IconChevronDown size={13} aria-hidden="true" />
      </UnstyledButton></Menu.Target>
      <Menu.Dropdown aria-label="Saved servers">
        {item(null, local.name)}
        {servers.profiles.map(profile => item(profile.origin, profile.name))}
        <Menu.Divider />
        <Menu.Item leftSection={<IconPlus size={15} aria-hidden="true" />} onClick={onAdd}>Add server…</Menu.Item>
      </Menu.Dropdown>
    </Menu>
    {error && <Alert mt="xs" color="red" role="alert">{error}</Alert>}
  </div>;
}
