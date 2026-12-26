import { ActionIcon, UnstyledButton } from '@mantine/core';
import { IconArchive, IconChevronRight, IconClockPause, IconGitBranch } from '@tabler/icons-react';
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

function SessionCards({ rows, onOpen, onPark, onArchive }: InboxProps) {
  return <div className="inbox-cards">
    {rows.map(row => <div className="inbox-card" key={row.title} data-element="Inbox session card">
      <UnstyledButton className="inbox-open" aria-label={`${row.status === 'later' ? 'Resume' : 'Open'} ${row.title}`} onClick={() => onOpen(row)}>
        <span className="inbox-card-heading">
          <i className="status-dot" data-status={row.status} aria-hidden="true" />
          <strong>{row.project}</strong>
          <span className="inbox-branch"><IconGitBranch size={14} />{row.branch}</span>
        </span>
        <span className="inbox-session-title">{row.title}</span>
      </UnstyledButton>
      <div className="inbox-tools">
        <small>{row.time}</small>
        {row.status !== 'working' && row.status !== 'later' && <ActionIcon color="gray" size={22} variant="subtle" aria-label={`Move ${row.title} to Later`} onClick={() => onPark(row)}><IconClockPause size={14} /></ActionIcon>}
        {row.status !== 'working' && <ActionIcon color="gray" size={22} variant="subtle" aria-label={`Archive ${row.title}`} onClick={() => onArchive(row)}><IconArchive size={14} /></ActionIcon>}
      </div>
    </div>)}
  </div>;
}

export function Inbox({ rows, ...actions }: InboxProps) {
  const [workingOpen, setWorkingOpen] = useState(false);
  const [laterOpen, setLaterOpen] = useState(false);
  const sections = [
    { id: 'blocked', label: 'Blocked' }, { id: 'ready', label: 'Ready' },
    { id: 'working', label: 'Working', open: workingOpen, toggle: setWorkingOpen },
    { id: 'later', label: 'Later', open: laterOpen, toggle: setLaterOpen },
  ];
  return <div className="inbox" data-element="Home inbox">
    {sections.map(({ id, label, open, toggle }) => {
      const matching = rows.filter(row => row.status === id);
      if (!matching.length) return null;
      return <section className="inbox-section" key={id} aria-label={label}>
        {toggle ? <UnstyledButton className="inbox-toggle" aria-expanded={open} aria-controls={`inbox-${id}`} onClick={() => toggle(!open)}>
          <IconChevronRight className="chevron" size={13} /><span>{label}</span><small>{matching.length}</small>
        </UnstyledButton> : <h2>{label}</h2>}
        <div id={`inbox-${id}`} hidden={open === false}><SessionCards rows={matching} {...actions} /></div>
      </section>;
    })}
  </div>;
}
