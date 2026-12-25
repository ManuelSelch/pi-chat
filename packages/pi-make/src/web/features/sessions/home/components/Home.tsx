import type { ReactNode } from "react";
import type { PluginCommand } from "@manuelselch/pi-sdk/plugins";
import { ActionIcon, Group } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import styles from "./Home.module.css";

export function Home({ children, commands = [] }: { children?: ReactNode; commands?: readonly PluginCommand[] }) {
  return <section aria-label="Session activity" className={styles.page}>
    {commands.length > 0 && <Group justify="flex-end" mb="md" gap="xs">{commands.map(command => <ActionIcon key={command.id} size={28} color="gray" variant="light" disabled={command.disabled}
      aria-label={command.name} onClick={() => command.run()}><IconPlus size={17}/></ActionIcon>)}</Group>}
    {children}
  </section>;
}
