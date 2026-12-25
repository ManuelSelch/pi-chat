import { useState } from "react";
import { ActionIcon, Badge, Button, Checkbox, Group, Modal, Paper, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconArchive, IconArrowUp, IconGitBranch, IconLayoutDashboard, IconRotateClockwise } from "@tabler/icons-react";

interface ArchiveMockupProps {
  shared: boolean;
  initiallyRunning: boolean;
}

export function ArchiveMockup({ shared, initiallyRunning }: ArchiveMockupProps) {
  const [query, setQuery] = useState("/archive");
  const [archived, setArchived] = useState(false);
  const [running, setRunning] = useState(initiallyRunning);
  const [confirming, setConfirming] = useState(false);
  const [stopApps, setStopApps] = useState(false);

  function archive(stopApps: boolean) {
    setConfirming(false);
    setArchived(true);
    if (stopApps) setRunning(false);
    setQuery("");
  }

  function openArchive() {
    if (shared || !running) return archive(false);
    setStopApps(false);
    setConfirming(true);
  }

  function reset() {
    setConfirming(false);
    setArchived(false);
    setRunning(initiallyRunning);
    setQuery("/archive");
  }

  const showAction = query.startsWith("/") && "archive session".includes(query.slice(1).toLowerCase());

  return (
    <main className="archive-workspace">
      <header className="archive-header">
        <Group gap={8}><IconGitBranch size={16} /><Text size="sm" fw={600}>feat/session-cleanup</Text></Group>
        <ActionIcon variant="subtle" color="gray" aria-label="Reset mockup" onClick={reset}><IconRotateClockwise size={16} /></ActionIcon>
      </header>
      <section className="archive-chat" aria-label="Session">
        <Stack className="archive-transcript" gap={12}>
          {archived ? (
            <Group gap={8} role="status"><IconArchive size={16} /><Text size="sm">Session archived</Text></Group>
          ) : (
            <>
              <Paper className="archive-message" p="sm" radius="md"><Text size="sm">Start the dashboard so I can check the changes.</Text></Paper>
              <Text size="sm">{initiallyRunning ? "The dashboard is running in this worktree." : "The dashboard is stopped."}</Text>
            </>
          )}
        </Stack>
        {!archived && <div className="archive-composer">
          {showAction && (
            <Paper data-element="Archive commands" withBorder radius="md" shadow="md" mb="xs" p={4} role="listbox" aria-label="Commands">
              <UnstyledButton className="archive-option" role="option" aria-selected="true" onClick={openArchive}>
                <Group gap={6}><Text size="sm" fw={600}>Archive Session</Text><Badge size="xs" variant="light">session</Badge></Group>
                <Text size="xs" c="dimmed">Archive this session and close its runtime</Text>
              </UnstyledButton>
            </Paper>
          )}
          <TextInput
            aria-label="Message Pi"
            value={query}
            radius="md"
            size="md"
            onChange={event => setQuery(event.currentTarget.value)}
            onKeyDown={event => {
              if (event.key === "Escape") setQuery("");
              if (event.key === "Enter" && showAction) openArchive();
            }}
            rightSection={<ActionIcon aria-label="Run selected command" disabled={!showAction} onClick={openArchive}><IconArrowUp size={16} /></ActionIcon>}
          />
        </div>}
      </section>
      <aside className="archive-sidebar" aria-label="Worktree status">
        <Group gap={8} wrap="nowrap"><IconLayoutDashboard size={16} /><Text size="sm" fw={600}>Dashboard</Text><Badge color={running ? "teal" : "gray"} variant="light" size="sm" role="status">{running ? "Running" : "Stopped"}</Badge></Group>
        {shared && <Text size="xs" c="dimmed" mt="xs">Another session is open in this worktree.</Text>}
      </aside>
      <Modal opened={confirming} onClose={() => setConfirming(false)} title="Archive Session" centered size="sm">
        <Stack gap="lg">
          <Checkbox
            data-element="Managed Apps archive option"
            label="Also stop Managed Apps in this worktree"
            checked={stopApps}
            onChange={event => setStopApps(event.currentTarget.checked)}
          />
          <Group justify="flex-end" gap="xs">
            <Button data-autofocus variant="default" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button onClick={() => archive(stopApps)}>Archive</Button>
          </Group>
        </Stack>
      </Modal>
    </main>
  );
}
