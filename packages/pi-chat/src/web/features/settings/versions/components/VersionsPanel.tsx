import { Text } from "@mantine/core";

export function VersionsPanel({ chat }: { chat: string }) {
  return <Text component="footer" size="xs" c="dimmed" ta="center">Pi Chat {chat}</Text>;
}
