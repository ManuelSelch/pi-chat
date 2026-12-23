import { Text } from "@mantine/core";

export interface BrowserPanelProps {
  url: string | null;
  frameKey: string;
}

export function BrowserPanel({ url, frameKey }: BrowserPanelProps) {
  return <section aria-label="Browser preview" className="flex min-h-0 min-w-0 flex-1 flex-col">
    {url
      ? <iframe key={frameKey} aria-label="Session preview" src={url}
          sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads"
          allow="clipboard-write" referrerPolicy="no-referrer"
          className="min-h-0 w-full flex-1 border-0 bg-white" />
      : <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <Text size="sm" fw={500}>Preview this session’s app</Text>
          <Text size="xs" c="dimmed">Open a preview link or use the globe to enter a URL.</Text>
        </div>}
  </section>;
}
