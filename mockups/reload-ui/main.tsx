import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button, Group, Loader, MantineProvider, Menu, Modal, Text } from "@mantine/core";
import { IconArrowLeft, IconPlayerPlay, IconPlayerStop, IconRefresh, IconTools } from "@tabler/icons-react";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import "@mantine/core/styles.css";
import "../desktop-launch/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

type Action = "start" | "stop" | "restart" | "rebuild";
type Server = "running" | "stopped" | "external";

function ServerMenuPreview({ initial }: { initial: string | null }) {
  const [server, setServer] = useState<Server>(initial === "stopped" || initial === "external" ? initial : "running");
  const [active, setActive] = useState(initial !== "stopped" && initial !== "external");
  const [open, setOpen] = useState(true);
  const [operation, setOperation] = useState<Action>();
  const [confirmation, setConfirmation] = useState<"stop" | "restart" | "rebuild">();
  const [settings, setSettings] = useState(false);
  const [uiBuild, setUiBuild] = useState<"building" | "reloading" | "failed">();
  const busy = !!operation || uiBuild === "building" || uiBuild === "reloading";
  const canManage = server !== "external";
  const running = server === "running";
  const progress = { start: "Starting server…", stop: "Stopping server…", restart: "Restarting server…", rebuild: "Building Pi Chat…" };

  const startOperation = (action: Action) => {
    if (action !== "start" && action !== "rebuild" && active) {
      setConfirmation(action);
      return;
    }
    setOperation(action);
  };

  useEffect(() => {
    if (!operation) return;
    const timer = window.setTimeout(() => {
      if (operation === "rebuild" && active) {
        setConfirmation("rebuild");
      } else {
        setServer(operation === "stop" ? "stopped" : "running");
        if (operation !== "start") setActive(false);
      }
      setOperation(undefined);
    }, operation === "rebuild" ? 1400 : 650);
    return () => window.clearTimeout(timer);
  }, [operation, active]);

  useEffect(() => {
    if (uiBuild !== "building" && uiBuild !== "reloading") return;
    const timer = window.setTimeout(() => {
      if (uiBuild === "reloading") setUiBuild(undefined);
      else setUiBuild(initial === "build-fails" ? "failed" : "reloading");
    }, uiBuild === "building" ? 1400 : 500);
    return () => window.clearTimeout(timer);
  }, [uiBuild, initial]);

  return <main className="desktop" data-element="macOS desktop">
    <div className="menu-bar" data-element="macOS menu bar">
      {open && <>
        <Menu position="bottom-start" shadow="md">
          <Menu.Target><button className="app-menu">Pi Chat</button></Menu.Target>
          <Menu.Dropdown>
            <Menu.Item disabled={server === "stopped"} onClick={() => setSettings(true)} rightSection="⌘,">Settings…</Menu.Item>
            <Menu.Divider/>
            <Menu.Item onClick={() => { setOpen(false); setSettings(false); }} rightSection="⌘Q">Quit Pi Chat</Menu.Item>
          </Menu.Dropdown>
        </Menu>
        <Menu position="bottom-start" shadow="md">
          <Menu.Target><button className="app-menu">Pi</button></Menu.Target>
          <Menu.Dropdown data-element="Pi server controls">
            <Menu.Label>{operation ? progress[operation] : !canManage ? "External server" : running ? "Local server running" : "Local server stopped"}</Menu.Label>
            {canManage && <>
              {running
                ? <Menu.Item disabled={busy} leftSection={<IconPlayerStop size={15}/>} onClick={() => startOperation("stop")}>Stop Server</Menu.Item>
                : <Menu.Item disabled={busy} leftSection={<IconPlayerPlay size={15}/>} onClick={() => startOperation("start")}>Start Server</Menu.Item>}
              <Menu.Item disabled={!running || busy} leftSection={<IconRefresh size={15}/>} onClick={() => startOperation("restart")}>Restart Server</Menu.Item>
              <Menu.Divider/>
              <Menu.Item disabled={!running || busy} leftSection={<IconRefresh size={15}/>} onClick={() => setUiBuild("building")}>Reload UI</Menu.Item>
              <Menu.Item disabled={!running || busy} leftSection={<IconTools size={15}/>} onClick={() => startOperation("rebuild")}>Rebuild &amp; Restart</Menu.Item>
            </>}
          </Menu.Dropdown>
        </Menu>
      </>}
    </div>

    {open ? <section className="window" aria-label="Pi Chat window">
      <header className="titlebar" aria-label="Window controls"><span className="traffic-lights" aria-hidden="true"><i/><i/><i/></span></header>
      {uiBuild === "reloading" ? <div className="launch" role="status"><Loader size="xs"/><Text size="sm">Reloading UI…</Text></div> : server === "stopped" ? <div className="launch" data-element="Server stopped">
        <Text fw={600}>Server stopped</Text>
        <Button size="xs" disabled={!!operation} onClick={() => startOperation("start")}>Start Server</Button>
      </div> : settings ? <div className="workspace" data-element="Server settings">
        <aside>
          <button className="project" onClick={() => setSettings(false)}><IconArrowLeft size={15}/> Settings</button>
          <Text size="sm" px={8} mt="md" fw={600}>Server</Text>
        </aside>
        <section className="content">
          <Text fw={600} size="lg">Server</Text>
          <Text size="sm" c="dimmed" mt="xs">{canManage ? "Local server running" : "External server connected"}</Text>
          {canManage ? <section className="server-log" aria-label="Server logs">
            <Text size="sm" fw={600}>Server logs</Text>
            <pre>Pi Chat is listening on 127.0.0.1:8788</pre>
          </section> : <Text size="sm" mt="xl">Logs are managed by the server’s original launcher.</Text>}
        </section>
      </div> : <div className="workspace">
        <aside><Text size="xs" c="dimmed" fw={600}>PROJECTS</Text><Text size="sm" px={8}>pi-chat</Text></aside>
        <article className="content">
          <Text fw={600} size="lg">Desktop launch</Text>
          <p className="user-message">Check the local launch flow.</p>
          <Text size="sm">The workspace opens without creating a new session.</Text>
          {active && <Group gap="xs" mt="md"><Loader size="xs"/><Text size="sm" c="dimmed">Running checks…</Text></Group>}
        </article>
      </div>}
      {operation && <footer className="status" role="status"><Loader size="xs"/><Text size="sm">{progress[operation]}</Text></footer>}
      {uiBuild === "building" && <footer className="status" role="status"><Loader size="xs"/><Text size="sm">Building frontend…</Text></footer>}
      {uiBuild === "failed" && <footer className="status" role="status"><Text size="sm">Frontend build failed. Still using the previous UI.</Text><Button size="compact-xs" variant="default" onClick={() => setUiBuild(undefined)}>Dismiss</Button></footer>}
    </section> : <div className="simulated-dock">
      <Button variant="default" onClick={() => setOpen(true)}>Open Pi Chat</Button>
    </div>}

    <Modal opened={!!confirmation} onClose={() => setConfirmation(undefined)} centered title={confirmation === "stop" ? "Stop server?" : "Restart server?"}>
      <Text size="sm">An agent is still running. This stops the run, but keeps your saved conversation.</Text>
      <Group justify="end" mt="lg">
        <Button size="xs" variant="default" onClick={() => setConfirmation(undefined)}>Cancel</Button>
        <Button size="xs" color={confirmation === "stop" ? "red" : undefined} onClick={() => {
          setActive(false);
          setOperation(confirmation === "stop" ? "stop" : "restart");
          setConfirmation(undefined);
        }}>{confirmation === "stop" ? "Stop Server" : "Restart Server"}</Button>
      </Group>
    </Modal>
  </main>;
}

if (import.meta.env.DEV) seedAgentationSettings();
const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "";
const root = createRoot(document.getElementById("root")!);
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount());
root.render(<MantineProvider defaultColorScheme="auto">
  <ServerMenuPreview initial={params.get("state")} />
  {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
</MantineProvider>);
