import type { ReactNode } from "react";
import type { PluginCommand } from "@manuelselch/pi-sdk/plugins";
import { ActionIcon, Group } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import styles from "./Home.module.css";

export function Home({ children, commands = [] }: { children?: ReactNode; commands?: readonly PluginCommand[] }) {
  return <section aria-label="Session activity" className={styles.page}>
    <header className={styles.masthead}>
      <img className={styles.logo} src={`${import.meta.env.BASE_URL}pi.svg`} alt="Pi Make" width={58} height={58} />
      <h1>Let’s cook</h1>
    </header>
    {commands.length > 0 && <Group className={styles.commands} justify="flex-end" gap="xs">{commands.map(command => <ActionIcon key={command.id} size={28} color="gray" variant="light" disabled={command.disabled}
      aria-label={command.name} onClick={() => command.run()}><IconPlus size={17}/></ActionIcon>)}</Group>}
    <div className={styles.activity}>{children}</div>
  </section>;
}
