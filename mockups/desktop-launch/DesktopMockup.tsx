import { useEffect, useState } from "react";
import { Button, Group, Loader, Menu, Modal, Text } from "@mantine/core";
import { IconMessage, IconRefresh, IconTerminal } from "@tabler/icons-react";

type Phase = "starting" | "startup-error" | "home" | "conversation" | "building" | "build-error" | "confirm" | "restarting" | "updated";

export function DesktopMockup({ scenario }: { scenario: string | null }) {
  const [phase, setPhase] = useState<Phase>(scenario === "startup-error" ? "startup-error" :
    scenario === "working" || scenario === "build-error" ? "conversation" : "starting");
  const [showLog, setShowLog] = useState(false);
  const [activeRun, setActiveRun] = useState(scenario === "working");
  const [hasConversation, setHasConversation] = useState(scenario === "working" || scenario === "build-error");

  useEffect(() => {
    const next = phase === "starting" ? "home" :
      phase === "building" ? (scenario === "build-error" ? "build-error" : activeRun ? "confirm" : "restarting") :
      phase === "restarting" ? "updated" : null;
    if (!next) return;
    const timer = window.setTimeout(() => setPhase(next), phase === "building" ? 1400 : 850);
    return () => window.clearTimeout(timer);
  }, [phase, scenario, activeRun]);

  const launching = phase === "starting" || phase === "startup-error";
  const busy = phase === "building" || phase === "confirm" || phase === "restarting";
  const status = phase === "building" ? "Building Pi Chat…" :
    phase === "restarting" ? "Restarting Pi Chat…" :
    phase === "updated" ? "Pi Chat updated" :
    phase === "build-error" ? "Build failed. The previous build is still running." : null;

  return <main className="desktop" data-element="macOS desktop">
    <div className="menu-bar" data-element="macOS menu bar">
      <Menu position="bottom-start" shadow="md">
        <Menu.Target><button className="app-menu">Pi Chat</button></Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>Development</Menu.Label>
          <Menu.Item leftSection={<IconRefresh size={15} />} disabled={busy || launching}
            onClick={() => setPhase("building")}>Rebuild &amp; Restart</Menu.Item>
        </Menu.Dropdown>
      </Menu>
    </div>

    <section className="window" data-element="Pi Chat window" aria-label="Pi Chat window">
      <header className="titlebar">
        <span className="traffic-lights" aria-hidden="true"><i /><i /><i /></span>
        Pi Chat
      </header>
      {launching ? <div className="launch" data-element="Startup status">
        {phase === "starting" ? <><Loader size="sm" /><Text>Starting Pi Chat…</Text></> : <>
          <Text fw={600}>Pi Chat couldn’t start</Text>
          <Text c="dimmed" size="sm">The local server did not become ready.</Text>
          <Group gap="xs" mt="xs">
            <Button size="xs" variant="default" onClick={() => setShowLog(true)}>Show Logs</Button>
            <Button size="xs" onClick={() => setPhase("starting")}>Retry</Button>
          </Group>
        </>}
      </div> : <div className="workspace">
        <aside>
          <Text size="xs" c="dimmed" fw={600}>PROJECTS</Text>
          <button className="project" onClick={() => { setHasConversation(false); if (phase === "updated") setPhase("home"); }}>pi-chat</button>
          {(scenario === "working" || scenario === "build-error") &&
            <button className="project" aria-current={hasConversation ? "page" : undefined} onClick={() => setHasConversation(true)}>
              <IconMessage size={15} /> Desktop launch
            </button>}
        </aside>
        <article className="content">
          <Text fw={600} size="lg">{hasConversation ? "Desktop launch" : "pi-chat"}</Text>
          {hasConversation ? <>
            <p className="user-message">Check the local launch flow.</p>
            <Text size="sm">The workspace opens without creating a new session.</Text>
            {activeRun && <Group gap="xs" mt="md"><Loader size="xs" /><Text size="sm" c="dimmed">Running checks…</Text></Group>}
          </> : <Text size="sm" c="dimmed" mt="sm">Select a conversation to continue.</Text>}
        </article>
      </div>}
      {status && <footer className="status" data-element="Native build status" role="status">
        {(phase === "building" || phase === "restarting") && <Loader size="xs" />}
        <Text size="sm">{status}</Text>
        {phase === "build-error" && <Button size="compact-xs" variant="default" onClick={() => setShowLog(true)}>View Build Log</Button>}
      </footer>}
    </section>

    <Modal opened={phase === "confirm"} onClose={() => setPhase("conversation")} centered title="Restart Pi Chat?">
      <Text size="sm">An agent is still running. Restarting stops it, but keeps your saved conversation.</Text>
      <Group justify="end" mt="lg">
        <Button size="xs" variant="default" onClick={() => setPhase("conversation")}>Not Now</Button>
        <Button size="xs" onClick={() => { setActiveRun(false); setPhase("restarting"); }}>Restart</Button>
      </Group>
    </Modal>
    <Modal opened={showLog} onClose={() => setShowLog(false)} centered title={launching ? "Startup Log" : "Build Log"}>
      <Group gap="xs" wrap="nowrap"><IconTerminal size={16} /><Text size="sm" ff="monospace">
        {launching ? "Readiness check timed out." : "Build failed: TypeScript check returned an error."}
      </Text></Group>
    </Modal>
  </main>;
}
