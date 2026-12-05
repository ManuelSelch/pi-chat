import { useState } from "react";
import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme, ActionIcon, Group, Text, Textarea, Tabs, TextInput, UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight, IconBrowser, IconExternalLink, IconLayoutSidebarRight, IconX } from "@tabler/icons-react";
import { Agentation } from "agentation";
import "@mantine/core/styles.css";
import "./styles.css";

function PreviewWidget({ onOpen }: { onOpen?: () => void }) {
  const [expanded, setExpanded] = useState(true);
  return <section className="widget">
    <UnstyledButton onClick={() => setExpanded(!expanded)} aria-expanded={expanded}><Group gap={6}>{expanded ? <IconChevronDown size={14}/> : <IconChevronRight size={14}/>}<Text size="xs" c="dimmed">Preview</Text></Group></UnstyledButton>
    {expanded && <Group mt={6} gap={12} wrap="wrap">
      <a href="http://localhost:5173" target="_blank" rel="noopener noreferrer">Frontend <IconExternalLink size={12}/></a>
      {onOpen && <ActionIcon variant="subtle" color="gray" size="sm" aria-label="Open in sidebar" onClick={onOpen}><IconBrowser size={14}/></ActionIcon>}
    </Group>}
  </section>;
}
function WidgetBrowserMockup() {
  const [opened, setOpened] = useState(false);
  const enabled = new URLSearchParams(location.search).get("state") !== "no-plugin";
  return <div className="workspace">
    <header><Text fw={600}>Pi Chat</Text><Text c="dimmed" size="sm">Preview integration</Text><ActionIcon aria-label="Toggle side panel" variant="subtle" color="gray" onClick={()=>setOpened(!opened)}><IconLayoutSidebarRight size={18}/></ActionIcon></header>
    <div className="columns"><main>
      <div className="transcript"><Text size="sm" c="dimmed">You</Text><Text mt={6}>Start the frontend preview.</Text><Text size="sm" c="dimmed" mt={32}>Assistant</Text><Text mt={6}>The frontend preview is running.</Text></div>
      <PreviewWidget onOpen={enabled ? ()=>setOpened(true) : undefined}/>
      <Textarea aria-label="Message" placeholder="Message Pi…" minRows={3}/>
    </main>{opened && <aside>
      <Group justify="space-between"><Tabs value="browser"><Tabs.List><Tabs.Tab value="changes">Changes</Tabs.Tab><Tabs.Tab value="files">Files</Tabs.Tab><Tabs.Tab value="browser" leftSection={<IconBrowser size={14}/>}>Browser</Tabs.Tab></Tabs.List></Tabs><ActionIcon aria-label="Close side panel" variant="subtle" color="gray" onClick={()=>setOpened(false)}><IconX size={16}/></ActionIcon></Group>
      <TextInput aria-label="Preview URL" value="http://localhost:5173/" readOnly mt={12}/>
      <div className="fake-app"><Text size="xl" fw={600}>Frontend preview</Text><Text c="dimmed" mt={8}>Example app content</Text></div>
    </aside>}</div>
  </div>;
}
const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById("root")!).render(<MantineProvider theme={theme} forceColorScheme="dark"><WidgetBrowserMockup/>{import.meta.env.DEV && <Agentation/>}</MantineProvider>);
