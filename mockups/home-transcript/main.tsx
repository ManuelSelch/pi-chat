import { ActionIcon, Button, Drawer, Group, MantineProvider, Modal, Paper, Stack, Text, TextInput, Textarea, Title, UnstyledButton, createTheme } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import { IconArchive, IconArrowUp, IconChevronRight, IconClockPause, IconGitBranch, IconLayoutSidebar, IconX } from "@tabler/icons-react";
import { Agentation } from "agentation";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "true";
if (import.meta.env.DEV) seedAgentationSettings();
const entry = params.get("state");
const theme = createTheme({ defaultRadius: "md", primaryColor: "gray", fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
const cssVariablesResolver = () => ({ variables: {}, light: {}, dark: {
  "--mantine-color-body": "var(--page)", "--mantine-color-text": "#f6f6f6",
  "--mantine-color-dimmed": "var(--muted)", "--mantine-color-default": "var(--panel)",
  "--mantine-color-default-border": "var(--border)", "--mantine-color-default-hover": "var(--hover)",
} });

type Status = "Blocked" | "Ready" | "Working" | "Later";
type Session = { id: string; project: string; branch?: string; title: string; status: Status; time?: string };
const examples: Session[] = [
  { id: "1", project: "pi-chat", branch: "feat/worktree-menu", title: "Simplify worktree merge confirmation", status: "Blocked", time: "8m" },
  { id: "2", project: "pi-chat", branch: "feat/improve-home-ui", title: "Review Home and empty transcript", status: "Ready", time: "24m" },
  { id: "3", project: "pi-server", branch: "main", title: "Review session catalogue changes", status: "Ready", time: "43m" },
  { id: "4", project: "pi-chat", branch: "feat/plugin-toolbar", title: "Check plugin toolbar layout", status: "Working", time: "2m" },
  { id: "5", project: "Quick Chat", title: "Ideas for keyboard navigation", status: "Later", time: "1d" },
];
const newSession: Session = { id: "new", project: "pi-chat", branch: "feat/improve-home-ui", title: "New session", status: "Ready" };
const groups: Status[] = ["Blocked", "Ready", "Working", "Later"];

function SessionCard({ row, onOpen, onPark, onArchive }: { row: Session; onOpen(): void; onPark(): void; onArchive(): void }) {
  return <div className="activity-row">
    <UnstyledButton className="row-open" onClick={onOpen} aria-label={`${row.status === "Later" ? "Resume" : "Open"} ${row.title}`}>
      <Group className="row-title" gap={12} wrap="nowrap">
        <span className="status-dot" data-status={row.status} />
        <Text size="sm" fw={600} truncate>{row.project}</Text>
        {row.branch && <Group className="branch" wrap="nowrap" gap={4}><IconGitBranch size={14} /><Text size="sm" fw={600} truncate>{row.branch}</Text></Group>}
      </Group>
      <Text size="xs" c="dimmed" mt={6} pl={19} truncate>{row.title}</Text>
    </UnstyledButton>
    <Group className="row-tools" gap={6} wrap="nowrap">
      <Text className="row-time" size="10px" c="dimmed">{row.time}</Text>
      {row.status !== "Later" && row.status !== "Working" && <ActionIcon size={21} variant="subtle" disabled={row.status !== "Ready"} aria-label={`Move ${row.title} to Later`} onClick={onPark}><IconClockPause size={14} /></ActionIcon>}
      {row.status !== "Working" && <ActionIcon size={21} variant="subtle" disabled={row.status === "Blocked"} aria-label={`Archive ${row.title}`} onClick={onArchive}><IconArchive size={14} /></ActionIcon>}
    </Group>
  </div>;
}

function ActivityHome({ rows, onSessions, onOpen, onPark, onArchive }: { rows: Session[]; onSessions(): void; onOpen(row: Session): void; onPark(id: string): void; onArchive(id: string): void }) {
  const [expanded, setExpanded] = useState<Partial<Record<Status, boolean>>>({});
  return <main className="activity" data-element="Session activity">
    <Title order={1} size="lg" fw={600} mb="lg">Session activity</Title>
    {!rows.length && <Stack className="empty-activity" gap={8} align="flex-start" data-element="Home without activity">
      <Text size="sm" c="dimmed">No session activity</Text>
      <Button variant="subtle" size="compact-sm" px={0} leftSection={<IconLayoutSidebar size={14} />} onClick={onSessions}>Open Sessions</Button>
    </Stack>}
    {groups.map(status => {
      const matching = rows.filter(row => row.status === status);
      if (!matching.length) return null;
      const collapsible = status === "Working" || status === "Later";
      return <section className="activity-group" key={status} aria-label={status}>
        {collapsible ? <UnstyledButton className="group-toggle" aria-expanded={!!expanded[status]} onClick={() => setExpanded(old => ({ ...old, [status]: !old[status] }))}>
          <IconChevronRight size={13} /><Text size="xs">{status}</Text><Text size="xs" c="dimmed">{matching.length}</Text>
        </UnstyledButton> : <Title order={2} size="xs" fw={600} mb={10}>{status}</Title>}
        {(!collapsible || expanded[status]) && <div className="activity-cards">
          {matching.map(row => <SessionCard key={row.id} row={row} onOpen={() => onOpen(row)} onPark={() => onPark(row.id)} onArchive={() => onArchive(row.id)} />)}
        </div>}
      </section>;
    })}
  </main>;
}

function Transcript({ session }: { session: Session }) {
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<string[]>([]);
  function send() {
    if (!draft.trim()) return;
    setMessages(old => [...old, draft.trim()]);
    setDraft("");
  }
  return <>
    <main className="transcript" aria-label="Transcript" data-element="Transcript">
      {session.id !== "new" && <Text size="sm" c="dimmed" mb="md">{session.title}</Text>}
      <Stack gap="sm" align="flex-end" aria-live="polite">
        {messages.map((message, index) => <Paper key={index} bg="var(--panel)" p="sm"><Text size="sm" style={{ whiteSpace: "pre-wrap" }}>{message}</Text></Paper>)}
      </Stack>
    </main>
    <footer className="composer" data-element="Message composer">
      <Paper component="form" className="composer-panel" withBorder p={6} onSubmit={event => { event.preventDefault(); send(); }}>
        <Textarea variant="unstyled" aria-label="Message" placeholder="Type a message…" value={draft} onChange={event => setDraft(event.currentTarget.value)} autosize minRows={2} maxRows={6} onKeyDown={event => {
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          send();
        }} />
        <Group justify="flex-end" px={5} pb={3}><ActionIcon radius="xl" variant="filled" aria-label="Send message" type="submit" disabled={!draft.trim()}><IconArrowUp size={17} /></ActionIcon></Group>
      </Paper>
    </footer>
  </>;
}

function Mockup() {
  const [rows, setRows] = useState(entry === "empty-home" ? [] : examples);
  const [session, setSession] = useState<Session | null>(entry === "empty-transcript" ? newSession : null);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [dialog, setDialog] = useState<"Quick Switcher" | "Actions" | null>(null);
  const [query, setQuery] = useState("");
  const history = entry === "empty-home" ? examples : rows;
  useHotkeys([
    ["mod+shift+o", () => { setDialog("Quick Switcher"); setQuery(""); }],
    ["mod+k", () => setDialog("Actions")],
  ]);
  function open(row: Session) {
    setSession(row);
    setSessionsOpen(false);
    setDialog(null);
  }
  const matches = history.filter(row => [row.title, row.project, row.branch].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  return <div className="workspace">
    <Group component="header" className="workspace-header" gap="sm" wrap="nowrap" data-element="Workspace header">
      <ActionIcon variant="subtle" aria-label="Sessions" onClick={() => setSessionsOpen(true)}><IconLayoutSidebar size={18} /></ActionIcon>
      {session && <>
        <Text size="xs" c="dimmed" visibleFrom="sm">{session.project}</Text><IconChevronRight size={12} aria-hidden="true" />
        <Text size="xs" flex={1} truncate>{session.branch ?? session.title}</Text>
        <span className="status-dot" data-status={session.status} />
        <ActionIcon variant="subtle" aria-label="Close current session view" onClick={() => setSession(null)}><IconX size={18} /></ActionIcon>
      </>}
    </Group>
    {session ? <Transcript session={session} key={session.id} /> : <ActivityHome rows={rows}
      onSessions={() => setSessionsOpen(true)} onOpen={open}
      onPark={id => setRows(old => old.map(row => row.id === id ? { ...row, status: "Later" } : row))}
      onArchive={id => setRows(old => old.filter(row => row.id !== id))} />}
    <Drawer title="Sessions" opened={sessionsOpen} onClose={() => setSessionsOpen(false)} size="xs">
      <Stack gap={4}>{history.map(row => <Button key={row.id} variant="subtle" justify="flex-start" onClick={() => open(row)}>{row.title}</Button>)}</Stack>
    </Drawer>
    <Modal title={dialog ?? "Actions"} opened={dialog !== null} onClose={() => setDialog(null)}>
      {dialog === "Quick Switcher" ? <Stack gap="xs">
        <TextInput data-autofocus aria-label="Search sessions" placeholder="Search sessions…" value={query} onChange={event => setQuery(event.currentTarget.value)} onKeyDown={event => {
          if (event.key === "Enter" && matches[0]) open(matches[0]);
        }} />
        {matches.map(row => <Button key={row.id} variant="subtle" justify="flex-start" onClick={() => open(row)}>{row.title}</Button>)}
      </Stack> : <Button variant="subtle" onClick={() => open(newSession)}>New session</Button>}
    </Modal>
  </div>;
}

createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} cssVariablesResolver={cssVariablesResolver} forceColorScheme="dark">
    <Mockup />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
