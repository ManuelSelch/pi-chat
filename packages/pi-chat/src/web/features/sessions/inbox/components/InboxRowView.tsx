import { ActionIcon, Group, Text, UnstyledButton } from "@mantine/core";
import { IconArchive, IconArrowUpRight, IconClockPause, IconX } from "@tabler/icons-react";
import type { InboxRow } from "../utils/inbox-model.js";
import { InboxStatus } from "./InboxStatus.js";
import styles from "./Inbox.module.css";
import { worktreeLabel } from "../../utils/worktree-label.js";

interface InboxRowViewProps {
  row: InboxRow;
  active: boolean;
  later?: boolean;
  pending: boolean;
  onSelect(): void;
  onPark(): void;
  onArchive(): void;
  onClose(): void;
}
export function InboxRowView({ row, active, later = false, pending, onSelect, onPark, onArchive, onClose }: InboxRowViewProps) {
  return <div className={`${styles.row} rounded-md border border-transparent ${active ? styles.selected : ""}`} data-session-inbox-row={row.key} data-session-id={row.sessionId} data-session-path={row.path} data-later={later || undefined}>
    <UnstyledButton display="block" w="100%" px={10} py={8} style={{ borderRadius: "var(--mantine-radius-md)", textAlign: "left" }} aria-label={`${later ? "Resume" : "Open"} ${row.title}`}
      aria-current={active ? "true" : undefined} disabled={pending && (later || !row.sessionId)} onClick={onSelect}>
      {later && <Text component="span" display="block" size="xs" c="dimmed" truncate mb={4}>{row.project}</Text>}
      <Group className={styles.primary} wrap="nowrap" gap={8}>
        <InboxStatus status={row.status} later={later} />
        <Text component="span" size="sm" truncate miw={0} flex={1}>{row.primaryLabel === row.branch ? worktreeLabel(row.primaryLabel) : row.primaryLabel}</Text>
        {later && <IconArrowUpRight size={14} className="shrink-0" />}
      </Group>
      {row.secondaryLabel && <Text size="xs" c="dimmed" truncate mt={4} pl={14}>{row.secondaryLabel}</Text>}
    </UnstyledButton>
    <InboxRowActions row={row} later={later} pending={pending} onPark={onPark} onArchive={onArchive} onClose={onClose} />
  </div>;
}

type InboxRowActionsProps = Pick<InboxRowViewProps, "row" | "later" | "pending" | "onPark" | "onArchive" | "onClose">;

function InboxRowActions({ row, later, pending, onPark, onArchive, onClose }: InboxRowActionsProps) {
  if (row.status === "running") return null;

  const showClose = !row.path && !!row.sessionId;
  const showArchive = !showClose;
  const showPark = showArchive && !later;
  const disabled = pending || row.status !== "idle";
  const savedActionsDisabled = disabled || !row.path;

  return <div className={`${styles.actions} flex items-center gap-0.5`}>
    {showClose && <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Close ${row.title}`}
      disabled={disabled} onClick={onClose}><IconX size={15} /></ActionIcon>}
    {showPark && <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Move ${row.title} to Later`}
      disabled={savedActionsDisabled} onClick={onPark}><IconClockPause size={15} /></ActionIcon>}
    {showArchive && <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Archive ${row.title}`}
      disabled={savedActionsDisabled} onClick={onArchive}><IconArchive size={15} /></ActionIcon>}
  </div>;
}
