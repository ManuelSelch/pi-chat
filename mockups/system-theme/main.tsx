import React from "react";
import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme, Button, Textarea, Badge, Group, ActionIcon } from "@mantine/core";
import { IconPlus, IconSend } from "@tabler/icons-react";
import { Agentation } from "agentation";
import "@mantine/core/styles.css";
import "./styles.css";

const dark = { page:"#18191e",panel:"#202127",sidebar:"#141519",text:"#e5e5ed",muted:"#999aa9",border:"#30313b",hover:"#282933",accent:"#8b9baf",selected:"#292f38",ready:"#7bbda4",blocked:"#f08080",working:"#e8a05b" };
const light = { page:"#f7f8fa",panel:"#ffffff",sidebar:"#eef0f3",text:"#252731",muted:"#626674",border:"#d7dbe2",hover:"#e9ecf1",accent:"#506780",selected:"#e0e7ef",ready:"#28735a",blocked:"#b63e49",working:"#965414" };
const variables = (c:typeof dark) => ({
  "--page":c.page,"--panel":c.panel,"--sidebar":c.sidebar,"--text":c.text,"--muted":c.muted,"--border":c.border,"--hover":c.hover,"--selected":c.selected,
  "--mantine-color-body":c.page,"--mantine-color-text":c.text,"--mantine-color-dimmed":c.muted,
  "--mantine-color-default":c.panel,"--mantine-color-default-hover":c.hover,"--mantine-color-default-color":c.text,"--mantine-color-default-border":c.border,
  "--mantine-color-blue-filled":c.accent,"--mantine-color-blue-filled-hover":c.accent,"--mantine-color-blue-contrast":c.panel,
  "--mantine-color-green-light-color":c.ready,"--mantine-color-red-light-color":c.blocked,"--mantine-color-orange-light-color":c.working,
});
function Sidebar() {
  return <aside><Group justify="space-between"><strong>Pi Chat</strong><ActionIcon variant="default" aria-label="New session"><IconPlus size={16}/></ActionIcon></Group><p className="muted">Sessions</p><div className="selected">System theme support</div><div className="session">Review navigation</div><div className="session">Update documentation</div></aside>;
}
function Conversation() {
  return <main><header><strong>System theme support</strong><Group gap="xs"><Badge color="green" variant="light">Ready</Badge><Badge color="orange" variant="light">Working</Badge><Badge color="red" variant="light">Blocked</Badge></Group></header><section><div className="user">Follow my system appearance automatically.</div><article><strong>Assistant</strong><p>The app follows your system setting, including changes while this page is open.</p><pre><code><span className="muted">// Theme configuration</span>{"\n"}defaultColorScheme: "auto"</code></pre><p className="muted">Checking theme variables…</p><div className="notice">Theme variables updated</div></article></section><footer><Textarea aria-label="Message" placeholder="Message…" autosize minRows={2}/><Group justify="space-between" mt="sm"><Button variant="default">Attach</Button><ActionIcon aria-label="Send message" size="lg"><IconSend size={17}/></ActionIcon></Group></footer></main>;
}
function Mockup() { return <div className="shell"><Sidebar/><Conversation/></div>; }
const mode = new URLSearchParams(location.search).get("mode");
createRoot(document.getElementById("root")!).render(<MantineProvider defaultColorScheme="auto" forceColorScheme={mode === "light" || mode === "dark" ? mode : undefined} theme={createTheme({ primaryColor:"blue",fontFamily:"system-ui, sans-serif",defaultRadius:"sm" })} cssVariablesResolver={()=>({variables:{},light:variables(light),dark:variables(dark)})}><Mockup/>{import.meta.env.DEV && <Agentation/>}</MantineProvider>);
