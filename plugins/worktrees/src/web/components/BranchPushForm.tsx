import { Alert, Button, Group, Loader, Select, Stack, Text } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";

interface BranchPushFormProps {
  phase: "closed" | "reading" | "confirm" | "pushing" | "error" | "done";
  destination: string;
  branch: string;
  remotes: readonly string[];
  firstPush: boolean;
  remote: string;
  failure?: string;
  blocked: boolean;
  onRemote(value: string): void;
  onConfirm(): void;
}

/** Push consent and result only; no Git policy or request ownership. */
export function BranchPushForm(p: BranchPushFormProps) {
  if (p.phase === "reading" || p.phase === "pushing") return <Group role="status" gap="xs"><Loader size={14} color="gray" /><Text size="sm">{p.phase === "reading" ? "Reading branch…" : `Pushing to ${p.destination}…`}</Text></Group>;
  if (p.phase === "done") return <Group role="status" gap="xs"><IconCheck size={16} /><Text size="sm">Up to date with {p.destination}.</Text></Group>;
  return <Stack gap="sm">
    {p.firstPush && <><Select data-autofocus autoFocus label="Remote" aria-label="Remote" size="xs" value={p.remote || null} onChange={value => p.onRemote(value ?? "")} data={[...p.remotes]} allowDeselect={false} comboboxProps={{ withinPortal: false }} />
      {p.remote && <Text size="xs" c="dimmed">First push sets {p.remote}/{p.branch} as upstream.</Text>}</>}
    {p.failure && <Alert role="alert" color="red" variant="light">{p.failure}</Alert>}
    <Group justify="flex-end"><Button size="compact-xs" color="gray" disabled={p.blocked} onClick={p.onConfirm}>{p.phase === "error" ? "Retry push" : p.firstPush ? "Push & set upstream" : "Push"}</Button></Group>
  </Stack>;
}
