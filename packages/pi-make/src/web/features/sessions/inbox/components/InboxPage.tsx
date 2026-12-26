import { useState, type ReactNode } from "react";
import { Alert, UnstyledButton } from "@mantine/core";
import { IconAlertCircle, IconChevronRight, IconCircleCheck, IconClockPause, IconLoader2 } from "@tabler/icons-react";
import type { InboxRow } from "../utils/inbox-model.js";
import { InboxCard } from "./InboxCard.js";
import styles from "./InboxPage.module.css";

export interface InboxPageProps {
  rows: readonly InboxRow[]; later: readonly InboxRow[]; pending: boolean; error?: string;
  laterOpen: boolean; onLaterToggle(): void;
  onOpen(row: InboxRow, later: boolean): void; onPark(row: InboxRow): void; onArchive(row: InboxRow): void;
}

const sections = {
  blocked: { label: "Blocked", icon: IconAlertCircle },
  ready: { label: "Ready", icon: IconCircleCheck },
  working: { label: "Working", icon: IconLoader2 },
  later: { label: "Later", icon: IconClockPause },
} as const;

export function InboxPage(p: InboxPageProps) {
  if (!p.rows.length && !p.later.length && !p.error) return null;
  const blocked = p.rows.filter(row => row.status === "blocked");
  const ready = p.rows.filter(row => row.status === "idle");
  const working = p.rows.filter(row => row.status === "running");
  const card = (row: InboxRow, later = false) => <InboxCard key={row.key} row={row} later={later} pending={p.pending}
    onOpen={() => p.onOpen(row, later)} onPark={() => p.onPark(row)} onArchive={() => p.onArchive(row)} />;
  return <div className={styles.inbox}>
    {p.error && <Alert color="red" role="alert">{p.error}</Alert>}
    {blocked.length > 0 && <InboxSection type="blocked" count={blocked.length}>{blocked.map(row => card(row))}</InboxSection>}
    {ready.length > 0 && <InboxSection type="ready" count={ready.length}>{ready.map(row => card(row))}</InboxSection>}
    {working.length > 0 && <WorkingSection count={working.length}>{working.map(row => card(row))}</WorkingSection>}
    {p.later.length > 0 && <InboxSection type="later" count={p.later.length} expanded={p.laterOpen} onToggle={p.onLaterToggle}>
      {p.later.map(row => card(row, true))}
    </InboxSection>}
  </div>;
}

function InboxSection({ type, count, children, expanded, onToggle }: {
  type: keyof typeof sections; count: number; children: ReactNode; expanded?: boolean; onToggle?: () => void;
}) {
  const { label, icon: Icon } = sections[type];
  const heading = <>
    <span className={styles.icon} aria-hidden="true"><Icon size={16} stroke={1.7} /></span>
    <span>{label}</span>
    <small className={styles.count}>{count}</small>
  </>;
  return <section className={styles.section} aria-label={label} data-status={type}>
    {onToggle ? <h2><UnstyledButton className={`${styles.heading} ${styles.toggle}`} aria-expanded={expanded} onClick={onToggle}>
      {heading}<IconChevronRight className={styles.chevron} size={15} aria-hidden="true" />
    </UnstyledButton></h2> : <h2 className={styles.heading}>{heading}</h2>}
    {expanded !== false && <div className={styles.cards}>{children}</div>}
  </section>;
}

function WorkingSection({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <InboxSection type="working" count={count} expanded={open} onToggle={() => setOpen(value => !value)}>
    {children}
  </InboxSection>;
}
