import { useId } from "react";
import { ActionIcon, UnstyledButton } from "@mantine/core";
import { IconArchive, IconClockPause } from "@tabler/icons-react";
import type { InboxRow } from "../utils/inbox-model.js";
import { relativeTime } from "../../../../utils/relative-time.js";
import { InboxStatus } from "./InboxStatus.js";
import styles from "./InboxPage.module.css";

interface InboxCardProps {
  row: InboxRow; later: boolean; pending: boolean;
  onOpen(): void; onPark(): void; onArchive(): void;
}
export function InboxCard({ row, later, pending, onOpen, onPark, onArchive }: InboxCardProps) {
  const checkoutId = useId();
  const checkout = row.worktreeLabel ?? row.project;
  const subtitle = row.checkoutSessionTitle?.trim() !== checkout ? row.checkoutSessionTitle : undefined;
  const ready = !later && row.status === "idle";
  const canMutate = !pending && row.status === "idle" && Boolean(row.path);
  return <div className={styles.card}>
    <UnstyledButton className={styles.open} disabled={pending && !row.sessionId}
      aria-label={`${later ? "Resume" : "Open"} ${row.title}`} aria-describedby={checkoutId} onClick={onOpen}>
      <span className={styles.marker}><InboxStatus status={row.status} later={later} /></span>
      <span className={styles.cardText}>
        <strong className={styles.checkout} id={checkoutId}>{checkout}</strong>
        <span className={styles.metadata}>
          {row.worktreeLabel && <span className={styles.project}>{row.project}</span>}
          {subtitle && <span className={styles.sessionName}>{subtitle}</span>}
        </span>
      </span>
    </UnstyledButton>
    <div className={styles.tools}>
      {ready && <ActionIcon className={styles.park} size={28} variant="subtle" color="gray" aria-label={`Move ${row.title} to Later`} disabled={!canMutate} onClick={onPark}><IconClockPause size={15} /></ActionIcon>}
      {(ready || (later && row.status === "idle")) && <ActionIcon className={styles.archive} size={28} variant="subtle" color="gray" aria-label={`Archive ${row.title}`} disabled={!canMutate} onClick={onArchive}><IconArchive size={15} /></ActionIcon>}
      {row.modified !== undefined && <small className={styles.time}>{relativeTime(row.modified).replace(/ ago$/, "")}</small>}
    </div>
  </div>;
}
