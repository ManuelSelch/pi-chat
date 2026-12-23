import { useRef, useState } from "react";
import { ActionIcon, Button, Switch, TextInput, UnstyledButton } from "@mantine/core";
import { IconAdjustments, IconArrowLeft, IconArrowUp, IconEye, IconFileText, IconPlug, IconServer, IconSettings, IconX } from "@tabler/icons-react";

const areas = [
  { label: "Preferences", icon: IconAdjustments },
  { label: "Agent access", icon: IconEye },
  { label: "Plugins", icon: IconPlug },
  { label: "Server", icon: IconServer },
] as const;
type Area = typeof areas[number]["label"];
type Access = { open: boolean; see: boolean };
const openPrompt = "Open README.md at line 10";
const seePrompt = "What text is selected in Files?";
const source = [
  "- [Pi Chat](packages/pi-chat/README.md): browser application and Pi launcher extension.",
  "- [Pi Server](packages/pi-server/README.md): HTTP/WebSocket hosting and Pi runtime integration.",
  "- [TypeScript SDK](packages/pi-sdk-typescript/README.md): protocol, client transport and synchronized state.",
  "- [Diff viewer plugin](plugins/diff-viewer/README.md): read-only Git comparisons in the optional right side panel.",
  "- [Token usage plugin](plugins/token-usage/README.md): token and cost charts from local Pi sessions in the optional right side panel.",
  "- [File viewer plugin](plugins/file-viewer/README.md): project file tree, source viewing and inline comments beside chat.",
  "- [Browser plugin](plugins/browser/README.md): session-scoped iframe previews beside chat.",
  "- [Terminal plugin](plugins/terminal/README.md): optional real session shells, services and nano beside chat.",
  "- [Folder opening plugin](plugins/folder-opening/README.md): isolated contract, browser UI and host logic.",
  "",
  "## Files and inline comments",
];

function Settings({ access, onAccess, close }: { access: Access; onAccess: (value: Access) => void; close: () => void }) {
  const [area, setArea] = useState<Area>("Agent access");
  const [endpoint, setEndpoint] = useState("ws://localhost:3141");
  const [saved, setSaved] = useState(endpoint);
  return <div className="settings">
    <aside className="rail">
      <Button variant="subtle" color="gray" justify="start" leftSection={<IconArrowLeft size={16} />} onClick={close}>Back to chat</Button>
      <nav aria-label="Settings">
        {areas.map(({ label, icon: Icon }) => <UnstyledButton key={label} aria-current={area === label ? "page" : undefined} onClick={() => setArea(label)}><Icon size={17} />{label}</UnstyledButton>)}
      </nav>
      <small>Pi Chat dev</small>
    </aside>
    <main className="settings-page" aria-labelledby="area">
      <div className="settings-content">
        <p className="eyebrow">Settings</p>
        <h1 id="area">{area}</h1>
        <section hidden={area !== "Agent access"} data-element="files-permissions">
          <h2><IconFileText size={17} /> Files</h2>
          <div className="rows">
            <Permission label="Open" value={access.open} onChange={open => onAccess({ ...access, open })} />
            <Permission label="See" value={access.see} onChange={see => onAccess({ ...access, see })} />
          </div>
        </section>
        <section className="rows" hidden={area !== "Preferences"} aria-label="Preferences">
          <Switch label="Compact transcript" />
          <Switch label="Notification sounds" defaultChecked />
          <Switch label="Agentation UI feedback" />
        </section>
        <section className="rows" hidden={area !== "Plugins"} aria-label="Plugins">
          {["Files", "Browser", "Terminal"].map(label => <Switch key={label} label={label} defaultChecked />)}
        </section>
        <section className="rows" hidden={area !== "Server"} aria-label="Server">
          <TextInput label="WebSocket endpoint" value={endpoint} onChange={event => setEndpoint(event.currentTarget.value)} />
          <div className="actions">
            <Button size="xs" variant="default" disabled={endpoint === saved || !/^wss?:\/\/.+/.test(endpoint)} onClick={() => setSaved(endpoint)}>Save and reload</Button>
            <Button size="xs" variant="subtle" onClick={() => { setEndpoint("ws://localhost:3141"); setSaved("ws://localhost:3141"); }}>Reset to default</Button>
          </div>
        </section>
      </div>
    </main>
  </div>;
}

function Permission({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return <Switch label={label} checked={value} onChange={event => onChange(event.currentTarget.checked)} classNames={{ root: "permission", body: "permission-body", labelWrapper: "permission-label" }} />;
}

export function Mockup({ state }: { state: string | null }) {
  const isDetached = state === "no-view";
  const [settings, setSettings] = useState(!isDetached);
  const [access, setAccess] = useState<Access>({ open: state === "open-only" || isDetached, see: false });
  const [fileOpen, setFileOpen] = useState(false);
  const [draft, setDraft] = useState(openPrompt);
  const [selection, setSelection] = useState("");
  const [turns, setTurns] = useState<{ prompt: string; result: string }[]>([]);
  const composer = useRef<HTMLInputElement>(null);

  function send() {
    const prompt = draft.trim();
    if (!prompt) return;
    let result: string;
    if (prompt === openPrompt) {
      if (!access.open) result = "Files Open is off.";
      else if (isDetached) result = "No active view.";
      else {
        setFileOpen(true);
        result = "Opened README.md at line 10.";
      }
    } else if (prompt === seePrompt) {
      if (!access.see) result = "Files See is off.";
      else if (isDetached) result = "No active view.";
      else result = selection ? `Selected text: ${selection}` : "No text selected.";
    } else result = "Use one of the sample prompts to simulate a tool call.";
    setTurns(previous => [...previous, { prompt, result }]);
    setDraft("");
  }

  return <>
    {settings && <Settings access={access} onAccess={setAccess} close={() => setSettings(false)} />}
    <div className="workspace" hidden={settings}>
      <main className="chat" aria-label="Conversation">
        <header><span>PIC-27: Files</span><ActionIcon aria-label="Settings" variant="subtle" color="gray" onClick={() => setSettings(true)}><IconSettings size={19} /></ActionIcon></header>
        <div className="transcript" aria-live="polite">
          {isDetached && <p className="note">Simulation: no window is showing this session.</p>}
          {turns.map(({ prompt, result }, index) => <div className="turn" key={index}><p>{prompt}</p><p>{result}</p></div>)}
        </div>
        <div className="compose">
          <div className="actions" aria-label="Sample prompts">
            <Button variant="default" size="xs" onClick={() => { setDraft(openPrompt); composer.current?.focus(); }}>Try Open</Button>
            <Button variant="default" size="xs" onClick={() => { setDraft(seePrompt); composer.current?.focus(); }}>Try See</Button>
          </div>
          <form onSubmit={event => { event.preventDefault(); send(); }}>
            <TextInput ref={composer} value={draft} aria-label="Message" placeholder="Message" onChange={event => setDraft(event.currentTarget.value)} />
            <ActionIcon size="lg" type="submit" aria-label="Send"><IconArrowUp size={18} /></ActionIcon>
          </form>
        </div>
      </main>
      {fileOpen && <aside className="files" aria-label="Files" onPointerUp={event => {
        const selected = window.getSelection();
        setSelection(selected?.anchorNode && selected.focusNode && event.currentTarget.contains(selected.anchorNode) && event.currentTarget.contains(selected.focusNode) ? selected.toString() : "");
      }}>
        <header><span><IconFileText size={16} /> README.md</span><ActionIcon variant="subtle" color="gray" aria-label="Close Files" onClick={() => { setFileOpen(false); setSelection(""); }}><IconX size={17} /></ActionIcon></header>
        <pre aria-label="README.md source">{source.map((line, index) => <div className="source-line" data-target={index === 5} key={index}><span aria-hidden="true">{index + 5}</span><code>{line || " "}</code></div>)}</pre>
      </aside>}
    </div>
  </>;
}
