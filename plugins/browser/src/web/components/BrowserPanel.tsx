import { ActionIcon, Button, Text, TextInput } from "@mantine/core";
import { IconExternalLink, IconReload, IconX } from "@tabler/icons-react";
import type { PreviewState } from "../stores/BrowserProvider.js";

export interface BrowserPanelProps {
  preview: PreviewState;
  frameKey: string;
  onAddressChange(address: string): void;
  onNavigate(): void;
  onReload(): void;
  onClear(): void;
}

export function BrowserPanel({ preview, frameKey, onAddressChange, onNavigate, onReload, onClear }: BrowserPanelProps) {
  return <section aria-label="Browser preview" className="flex min-h-0 min-w-0 flex-1 flex-col">
    <form aria-label="Preview navigation" className="flex shrink-0 items-start gap-2 border-b border-(--mantine-color-default-border) p-2"
      onSubmit={event => { event.preventDefault(); onNavigate(); }}>
      <TextInput aria-label="Preview URL" placeholder="http://localhost:5173" value={preview.address}
        onChange={event => onAddressChange(event.currentTarget.value)} error={preview.error}
        autoComplete="off" spellCheck={false} size="xs" className="min-w-0 flex-1" />
      <Button type="submit" size="compact-xs" h={30}>Go</Button>
      <ActionIcon variant="subtle" color="gray" h={30} aria-label="Reload preview" disabled={!preview.url} onClick={onReload}><IconReload size={16}/></ActionIcon>
      {preview.url && <ActionIcon component="a" href={preview.url} target="_blank" rel="noopener noreferrer"
        variant="subtle" color="gray" h={30} aria-label="Open preview externally"><IconExternalLink size={16}/></ActionIcon>}
      <ActionIcon variant="subtle" color="gray" h={30} aria-label="Clear preview" disabled={!preview.url && !preview.address} onClick={onClear}><IconX size={16}/></ActionIcon>
    </form>
    {preview.url
      ? <iframe key={frameKey} title="Session preview" src={preview.url}
          sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads"
          allow="clipboard-write" referrerPolicy="no-referrer"
          className="min-h-0 w-full flex-1 border-0 bg-white" />
      : <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <Text size="sm" fw={500}>Preview this session’s app</Text>
          <Text size="xs" c="dimmed">Start a development server or mockup, then paste its URL above. Each session keeps its own address.</Text>
        </div>}
    <div className="shrink-0 border-t border-(--mantine-color-default-border) px-3 py-2">
      <Text size="xs" c="dimmed">Trusted previews only. If embedding is blocked, open externally. Run Agentation inside the preview app.</Text>
    </div>
  </section>;
}
