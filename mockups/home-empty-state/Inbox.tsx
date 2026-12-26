import { ActionIcon, UnstyledButton } from '@mantine/core';
import { IconAlertCircle, IconArchive, IconChevronRight, IconCircleCheck, IconClockPause, IconGitBranch, IconLoader2 } from '@tabler/icons-react';
import { useState } from 'react';

export type Session = {
  title: string;
  project: string;
  branch: string;
  time: string;
  status: 'blocked' | 'ready' | 'working' | 'later';
};

type InboxProps = {
  rows: Session[];
  onOpen: (row: Session) => void;
  onPark: (row: Session) => void;
  onArchive: (row: Session) => void;
};

const statusIcons = { blocked: IconAlertCircle, ready: IconCircleCheck, working: IconLoader2, later: IconClockPause };

function SessionCards({ rows, onOpen, onPark, onArchive }: InboxProps) {
  return <div className="inbox-cards">
    {rows.map(row => <div className="inbox-card" key={row.title} data-element="Inbox session card">
      <UnstyledButton className="inbox-open" aria-label={`${row.status === 'later' ? 'Resume' : 'Open'} ${row.title}`} onClick={() => onOpen(row)}>
        <i className="status-dot" data-status={row.status} aria-hidden="true" />
        <span className="inbox-card-text">
          <strong className="inbox-session-title">{row.title}</strong>
          <span className="inbox-card-meta">
            <span className="inbox-project">{row.project}</span>
            <span className="inbox-branch"><IconGitBranch size={13} aria-hidden="true" /><span>{row.branch}</span></span>
          </span>
        </span>
      </UnstyledButton>
      <div className="inbox-tools">
        <small>{row.time}</small>
        {row.status !== 'working' && row.status !== 'later' && <ActionIcon color="gray" size={28} variant="subtle" disabled={row.status === 'blocked'} aria-label={`Move ${row.title} to Later`} onClick={() => onPark(row)}><IconClockPause size={15} /></ActionIcon>}
        {row.status !== 'working' && <ActionIcon color="gray" size={28} variant="subtle" disabled={row.status === 'blocked'} aria-label={`Archive ${row.title}`} onClick={() => onArchive(row)}><IconArchive size={15} /></ActionIcon>}
      </div>
    </div>)}
  </div>;
}

export function Inbox({ rows, initiallyWorkingOpen = false, ...actions }: InboxProps & { initiallyWorkingOpen?: boolean }) {
  const [workingOpen, setWorkingOpen] = useState(initiallyWorkingOpen);
  const [laterOpen, setLaterOpen] = useState(false);
  const sections = [
    { id: 'blocked', label: 'Blocked' }, { id: 'ready', label: 'Ready' },
    { id: 'working', label: 'Working', open: workingOpen, toggle: setWorkingOpen },
    { id: 'later', label: 'Later', open: laterOpen, toggle: setLaterOpen },
  ] as const;
  return <div className="inbox" data-element="Home inbox">
    {sections.map(section => {
      const { id, label } = section;
      const matching = rows.filter(row => row.status === id);
      if (!matching.length) return null;
      const StatusIcon = statusIcons[id];
      const heading = <>
        <span className="inbox-status-icon" aria-hidden="true"><StatusIcon size={16} stroke={1.7} /></span>
        <span>{label}</span>
        <small className="inbox-count">{matching.length}</small>
      </>;
      return <section className="inbox-section" key={id} data-status={id} aria-label={label}>
        {'toggle' in section ? <>
          <h2><UnstyledButton className="inbox-heading inbox-toggle" aria-expanded={section.open} aria-controls={`inbox-${id}`} onClick={() => section.toggle(!section.open)}>
            {heading}<IconChevronRight className="chevron inbox-chevron" size={15} aria-hidden="true" />
          </UnstyledButton></h2>
          <div id={`inbox-${id}`} hidden={!section.open}><SessionCards rows={matching} {...actions} /></div>
        </> : <>
          <h2 className="inbox-heading">{heading}</h2>
          <SessionCards rows={matching} {...actions} />
        </>}
      </section>;
    })}
  </div>;
}
