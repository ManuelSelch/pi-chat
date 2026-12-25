import { useState } from "react";
import { Alert, Button, Divider, Group, Stack, Text, TextInput } from "@mantine/core";
import { IconCheck, IconDeviceLaptop, IconPlus, IconServer } from "@tabler/icons-react";
import type { SavedServer } from "../lib/servers-store.js";

export function ServerPicker({ homeLabel, home, profiles, active, onSelect, onAdd, error }: {
  homeLabel: string; home: boolean; profiles: SavedServer[]; active?: string;
  onSelect(origin: string | null): void; onAdd(): void; error?: string;
}) {
  function row(name: string, origin: string | null, selected: boolean) {
    const Icon = origin ? IconServer : IconDeviceLaptop;
    return <Button key={origin ?? "home"} variant={selected ? "light" : "subtle"} color={selected ? undefined : "gray"}
      justify="start" size="compact-sm" fullWidth h={34} px="xs" fw={400}
      leftSection={<Icon size={16} aria-hidden="true" />} rightSection={selected ? <IconCheck size={15} aria-hidden="true" /> : undefined}
      styles={{ label: { flex: 1, minWidth: 0, justifyContent: "start" } }}
      aria-current={selected ? "true" : undefined} data-autofocus={selected || undefined} onClick={() => onSelect(origin)}>
      <Text component="span" size="sm" miw={0} truncate>{name}</Text>
    </Button>;
  }
  return <Stack gap={4}>
    {error && <Alert color="red" role="alert">{error}</Alert>}
    <Stack gap={2} mah={280} style={{ overflowY: "auto" }} aria-label="Saved servers">
      {row(home ? homeLabel : `Back to ${homeLabel}`, null, home)}{profiles.map(profile => row(profile.name, profile.origin, !home && active === profile.origin))}
    </Stack>
    <Divider />
    <Button justify="start" variant="subtle" color="gray" leftSection={<IconPlus size={16} />} onClick={onAdd}>Add server…</Button>
  </Stack>;
}

export function AddServerForm({ onAdd, onBack, error }: {
  onAdd(name: string, address: string): string | undefined;
  onBack(): void; error?: string;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [validation, setValidation] = useState<string>();
  return <form onSubmit={event => { event.preventDefault(); setValidation(onAdd(name, address)); }} noValidate>
    <Stack gap="sm">
      {error && <Alert color="red" role="alert">{error}</Alert>}
      <TextInput label="Name" placeholder="Linux Box" required data-autofocus maxLength={64} value={name}
        onChange={event => { setName(event.currentTarget.value); setValidation(undefined); }} />
      <TextInput label="Pi Chat URL" placeholder="https://linux-box.vpn" type="url" required value={address} error={validation}
        onChange={event => { setAddress(event.currentTarget.value); setValidation(undefined); }} />
      <Group justify="end">
        <Button type="button" variant="default" onClick={onBack}>Back</Button>
        <Button type="submit" disabled={!name.trim() || !address.trim()}>Connect</Button>
      </Group>
    </Stack>
  </form>;
}
