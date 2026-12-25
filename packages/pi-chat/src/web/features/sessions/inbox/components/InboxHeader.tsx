import { ActionIcon, Text } from "@mantine/core";
import { WorkspaceHeader } from "../../../../components/WorkspaceHeader.js";
import { IconArchive, IconChevronRight, IconClockPause, IconLayoutSidebar, IconX } from "@tabler/icons-react";
import type { Tab } from "../../../../types/view-types.js";
import { InboxStatus } from "./InboxStatus.js";
import styles from "./Inbox.module.css";
import { ServerBadge, type ServerIdentity } from "../../../settings/server/components/SavedServerMenu.js";
import { SidePanelToggle } from "../../../../app/plugins/SidePanelProvider.js";
import { usePluginHeaderActions, usePluginHeaderContext } from "../../../../app/plugins/PluginProvider.js";

interface InboxHeaderProps {
  session: Tab | undefined; branch: string | undefined; title: string | undefined; server?: ServerIdentity;
  opened: boolean; disabled: boolean; pending: boolean; saved: boolean;
  onToggle(): void; onPark(): void; onArchive(): void; onCloseView(): void;
}
export function InboxHeader(p: InboxHeaderProps) {
  const title = p.session ? p.branch?.trim() || p.title : p.title;
  const headerContexts = usePluginHeaderContext();
  const headerActions = usePluginHeaderActions();
  return <WorkspaceHeader>
    <ActionIcon style={{ flexShrink: 0 }} variant="subtle" color="gray" aria-label="Sessions" data-projects-toggle aria-expanded={p.opened} onClick={p.onToggle}><IconLayoutSidebar size={18} /></ActionIcon>
    <div className={styles.headerContext}>
      <div className={styles.breadcrumb}>
        {p.session && <><Text size="xs" c="dimmed" visibleFrom="sm" maw="70%" miw={0} truncate>{p.session.projectName}</Text><IconChevronRight size={12} className="hidden shrink-0 sm:block" /></>}
        {p.session && headerContexts.length
          ? headerContexts.map(context => <context.Component key={context.id} />)
          : title && <Text size="xs" miw={0} flex={1} truncate>{title}</Text>}
      </div>
      {p.server && <ServerBadge server={p.server} />}
    </div>
    {p.session && <>
      <span className={styles.headerStatus}><InboxStatus status={p.session.status} /></span>
      <div className={styles.headerActions}>
        {!p.disabled && !p.pending && p.session.status === "idle" && p.saved && <>
          <ActionIcon size={28} variant="subtle" color="gray" aria-label="Move current session to Later" onClick={p.onPark}><IconClockPause size={18} /></ActionIcon>
          <ActionIcon size={28} variant="subtle" color="gray" aria-label="Archive current session" onClick={p.onArchive}><IconArchive size={18} /></ActionIcon>
        </>}
        <ActionIcon size={28} variant="subtle" color="gray" aria-label="Close current session view" onClick={p.onCloseView}><IconX size={18} /></ActionIcon>
        {headerActions.map(action => <action.Component key={action.id} />)}
      </div>
    </>}
    <SidePanelToggle />
  </WorkspaceHeader>;
}
