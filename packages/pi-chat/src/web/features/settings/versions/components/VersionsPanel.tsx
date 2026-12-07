import { Text } from "@mantine/core";

export function VersionsPanel({ chat }: { chat: string }) {
  return <Text component="footer" aria-label="Pi Chat version" size="xs" fz={11} c="dimmed" pt={22} pb={14}>Pi Chat {chat}</Text>;
}
