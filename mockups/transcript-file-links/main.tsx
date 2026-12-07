import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionIcon, Anchor, Group, MantineProvider, Text, UnstyledButton, createTheme } from "@mantine/core";
import { IconFile, IconGitCompare, IconLayoutSidebarRight, IconX } from "@tabler/icons-react";
import { Agentation } from "agentation";
import "@mantine/core/styles.css";
import "../file-viewer/styles.css";
import "./styles.css";

const lines = [
'import { client } from "./client";', '', 'export async function sendReview(sessionId: string, message: string) {',
'  const destination = sessionId;', '', '  // Keep drafts until confirmed delivery.',
'  const pending = client.waitForEcho(destination, message);', '',
'  await client.prompt(destination, message);', '  await pending;', '',
'  return { delivered: true };', '}', '', '// Drafts remain available when navigating between files.',
];
function LinkNavigationMockup() {
  const [opened, setOpened] = useState(false);
  const [path, setPath] = useState("");
  const [target, setTarget] = useState<number | null>(null);
  const [error, setError] = useState("");
  const rows = useRef(new Map<number, HTMLDivElement>());
  function open(next: string, line: number | null = null) {
    setOpened(true); setPath(next); setTarget(line);
    setError(next.endsWith(".pdf") ? "Only text files can be previewed." : next === "missing.ts" ? "File not found." : "");
    requestAnimationFrame(() => rows.current.get(line ?? 1)?.scrollIntoView({ block: "center" }));
  }
  return <div className="shell">
    <header><Group gap="xs"><Text fw={600} size="sm">Pi Chat</Text><span className="project-label">pi-chat</span></Group><ActionIcon aria-label="Toggle side panel" variant="subtle" color="gray" onClick={() => setOpened(!opened)}><IconLayoutSidebarRight size={19}/></ActionIcon></header>
    <div className="workspace" data-panel={opened}>
      <main className="chat"><div className="transcript">
        <div className="user-message">Where do we wait for review delivery?</div>
        <div className="assistant-message"><Text size="sm">See <Anchor href="#L9" onClick={e => {e.preventDefault();open("src/review/send-review.ts",9);}}>send-review.ts:9</Anchor>. Drafts clear only after the message echo.</Text>
        <Text size="sm" mt="md"><Anchor href="#file" onClick={e => {e.preventDefault();open("src/review/send-review.ts");}}>Open the full file</Anchor></Text>
        <Text size="sm" mt="md"><Anchor href="#L6" onClick={e => {e.preventDefault();open("src/review/send-review.ts",6);}}>Jump to line 6</Anchor></Text>
        <Text size="sm" mt="md"><Anchor href="#missing" onClick={e => {e.preventDefault();open("missing.ts");}}>missing.ts</Anchor></Text>
        <Text size="sm" mt="md"><Anchor href="#pdf" onClick={e => {e.preventDefault();open("report.pdf");}}>report.pdf</Anchor></Text></div>
      </div><div className="composer"><Text size="sm" c="dimmed">Message Pi…</Text></div></main>
      {opened && <aside className="viewer" aria-label="Side panel"><nav className="panel-tabs"><UnstyledButton><IconGitCompare size={16}/>Changes</UnstyledButton><UnstyledButton className="selected"><IconFile size={16}/>Files</UnstyledButton><ActionIcon ml="auto" aria-label="Close side panel" variant="subtle" color="gray" onClick={() => setOpened(false)}><IconX size={16}/></ActionIcon></nav>
      <div className="file-workspace"><div className="file-tree"><UnstyledButton className="tree-row" aria-current={path.startsWith("src/") ? "page" : undefined} onClick={() => open("src/review/send-review.ts")}><IconFile size={14}/>send-review.ts</UnstyledButton></div>
      <section className="file-content"><div className="file-heading"><div><Text size="xs">{path.split("/").pop()}{!error && target ? ":" + target : ""}</Text><Text size="xs" c="dimmed">{path.includes("/") ? "src/review" : ""}</Text></div></div>
      {error ? <Text role="alert" size="sm" c="red" p="md">{error}</Text> : <div className="source">{lines.map((line,i) => <div key={i} ref={el => {if(el) rows.current.set(i+1,el);else rows.current.delete(i+1);}} className="code-row" data-target={target===i+1}><span className="line-number">{i+1}</span><code>{line || " "}</code></div>)}</div>}</section></div></aside>}
    </div>
    {import.meta.env.DEV && <Agentation/>}
  </div>;
}
createRoot(document.getElementById("root")!).render(<MantineProvider theme={createTheme({primaryColor:"gray",defaultRadius:"sm"})} forceColorScheme="dark"><LinkNavigationMockup/></MantineProvider>);
