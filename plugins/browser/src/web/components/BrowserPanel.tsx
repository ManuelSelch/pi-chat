export interface BrowserPanelProps {
  name: string;
  url: string;
  frameKey: string;
  active: boolean;
}

export function BrowserPanel({ name, url, frameKey, active }: BrowserPanelProps) {
  return <section aria-label={name} hidden={!active} inert={!active}
    className={active ? "flex min-h-0 min-w-0 flex-1 flex-col" : "hidden"}>
    <iframe key={frameKey} title={name} aria-label="Session preview" src={url}
      sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads"
      allow="clipboard-write" referrerPolicy="no-referrer"
      className="min-h-0 w-full flex-1 border-0 bg-white"/>
  </section>;
}
