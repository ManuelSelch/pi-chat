import { Code, Stack, Text } from "@mantine/core";
import { useEffect, useState } from "react";

type Diagnostics = { status: "managed"; log: string } | { status: "external" | "unavailable" };
type DesktopWebKit = { webkit?: { messageHandlers?: { piChatDiagnostics?: { postMessage: (body: null) => Promise<Diagnostics> } } } };

export function DesktopServerSettings({ visible }: { visible: boolean }) {
  const [diagnostics, setDiagnostics] = useState<Diagnostics>();
  useEffect(() => {
    if (!visible) return;
    let active = true;
    const bridge = (window as Window & DesktopWebKit).webkit?.messageHandlers?.piChatDiagnostics;
    const unavailable = () => { if (active) setDiagnostics({ status: "unavailable" }); };
    if (bridge) void bridge.postMessage(null).then(value => { if (active) setDiagnostics(value); }, unavailable);
    else unavailable();
    return () => { active = false; };
  }, [visible]);

  if (!diagnostics) return <Text size="sm" c="dimmed">Loading server status…</Text>;
  if (diagnostics.status === "external") return <Text size="sm" c="dimmed">External server connected. Logs are managed by its original launcher.</Text>;
  if (diagnostics.status !== "managed") return <Text size="sm" c="dimmed">Server logs are unavailable.</Text>;
  return <Stack gap="sm">
    <Text size="sm" c="dimmed">Local server running</Text>
    <Text size="sm" fw={600}>Server logs</Text>
    <Code block aria-label="Server logs" style={{ maxHeight: 420, overflow: "auto" }}>{diagnostics.log}</Code>
  </Stack>;
}
