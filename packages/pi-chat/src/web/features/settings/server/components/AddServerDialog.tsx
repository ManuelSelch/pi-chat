import { useState } from "react";
import { Button, Group, Modal, Stack, TextInput } from "@mantine/core";

export function AddServerDialog({ onClose, onConnect }: { onClose(): void; onConnect(name: string, address: string): string | undefined }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string>();
  return <Modal opened onClose={onClose} title="Add server" centered>
    <form onSubmit={event => { event.preventDefault(); setError(onConnect(name, address)); }} noValidate>
      <Stack gap="sm">
        <TextInput label="Name" placeholder="Linux Box" required maxLength={64} value={name} data-autofocus onChange={event => { setName(event.currentTarget.value); setError(undefined); }} />
        <TextInput label="Pi Chat URL" placeholder="https://linux-box.vpn" type="url" required value={address} error={error} onChange={event => { setAddress(event.currentTarget.value); setError(undefined); }} />
        <Group justify="end"><Button type="submit" disabled={!name.trim() || !address.trim()}>Connect</Button></Group>
      </Stack>
    </form>
  </Modal>;
}
