import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionIcon, Box, Container, Group, MantineProvider, Paper, Text, Textarea, createTheme } from "@mantine/core";
import { IconArrowUp } from "@tabler/icons-react";
import { Agentation } from "agentation";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const params = new URLSearchParams(location.search);
document.documentElement.dataset.embed = params.get("embed") === "1" ? "1" : "0";
const longPrompt = [
  "Keep the changes focused on queued steering messages.",
  ...Array.from({ length: 12 }, (_, i) => `${i + 1}. Preserve the complete prompt text, including line breaks. The transcript should remain visible while a long instruction waits in the queue. Do not change how Pi accepts or consumes messages.`),
  "Final instruction: keep the composer available.",
].join("\n");
const initial = params.get("state") === "short" ? ["Keep keyboard shortcuts", "Do not add buttons"] : params.get("state") === "empty" ? [] : [longPrompt, "Also preserve duplicate messages and their order.", "Also preserve duplicate messages and their order."];

function SteeringMockup() {
  const [messages, setMessages] = useState(initial);
  const [input, setInput] = useState("");
  return <main className="chat">
    <header>Pi Chat</header>
    <div className="transcript"><Container size="sm">
      <Paper p="md" radius="md" className="user-message">Make the queued steering panel scrollable without hiding the transcript.</Paper>
      <Text mt="xl">I’ll keep the queue compact and preserve each instruction in full.</Text>
      <Text mt="md" c="dimmed" size="sm">Inspecting the composer layout…</Text>
    </Container></div>
    <footer><Container size="sm">
      {messages.length > 0 && <Paper component="section" role="region" aria-label="Queued steering" withBorder radius="md" p="sm" mb="xs" data-element="steering-queue">
        <Text size="xs" c="dimmed">Queued steering</Text>
        <Box className="queue-scroll" role="region" aria-label="Queued steering messages" data-element="scrollable-messages">
          <Box component="ul" mt={6} mb={0} pl="md" style={{ overflowWrap: "anywhere" }}>
            {messages.map((message, index) => <Text component="li" key={index} size="sm" style={{ whiteSpace: "pre-wrap" }}>{message}</Text>)}
          </Box>
        </Box>
      </Paper>}
      <Paper component="form" withBorder radius="lg" p="xs" shadow="md" onSubmit={event => { event.preventDefault(); if (!input.trim()) return; setMessages([...messages, input]); setInput(""); }}>
        <Textarea aria-label="Message Pi" placeholder="Steer Pi…" variant="unstyled" autosize minRows={2} maxRows={8} value={input} onChange={event => setInput(event.currentTarget.value)} styles={{ input: { padding: "8px 10px" } }}/>
        <Group justify="flex-end" px={5} pb={3}><ActionIcon aria-label="Send message" type="submit" radius="xl" variant="filled" disabled={!input.trim()}><IconArrowUp size={17}/></ActionIcon></Group>
      </Paper>
    </Container></footer>
  </main>;
}
createRoot(document.getElementById("root")!).render(<MantineProvider theme={createTheme({ primaryColor: "blue", fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' })} forceColorScheme="dark"><SteeringMockup/>{import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar"/>}</MantineProvider>);
