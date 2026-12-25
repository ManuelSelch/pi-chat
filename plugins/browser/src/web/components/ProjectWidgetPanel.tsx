import { ActionIcon, Alert, Button, Loader, Menu, Modal, Text } from "@mantine/core";
import { IconAlertCircle, IconCode, IconDots, IconLayoutDashboard, IconPlayerStop, IconTerminal2 } from "@tabler/icons-react";
import { useState, type ReactNode } from "react";
import type { PluginSidePanelProps } from "@manuelselch/pi-sdk/plugins";
import { previewUrl } from "../../domain/preview-url.js";
import type { ProjectWidget, ProjectWidgetDetails } from "../../project-widget-contract.js";
import { useProjectWidgets } from "../stores/project-widgets.js";
import { BrowserPanel } from "./BrowserPanel.js";

type Details = { kind: "setup" | "logs"; result?: ProjectWidgetDetails | null };

function WidgetContent({ widget, active, renderToolbar }: PluginSidePanelProps<ReactNode> & { widget: ProjectWidget }) {
  const widgets = useProjectWidgets();
  const [dialog, setDialog] = useState<Details | null>(null);
  const status = widgets.operation === "start" ? "starting" : widgets.operation === "stop" ? "stopping" : widget.status;
  let src: string | null = null;
  if (status === "ready" && widget.url) {
    try { src = previewUrl(widget.url, window.location.origin); }
    catch { /* An invalid frame URL must never reach the iframe. */ }
  }
  const error = widgets.error ?? widget.error ?? (status === "ready" && !src ? "The app returned an invalid preview address." : undefined);

  function openDetails(kind: Details["kind"]) {
    const request = { kind };
    setDialog(request);
    function complete(result: ProjectWidgetDetails | null) {
      setDialog(current => current === request ? { kind, result } : current);
    }
    void widgets.details(widget.id).then(complete, () => complete(null));
  }

  return <>
    {active && renderToolbar(<Menu position="bottom-end" shadow="md" transitionProps={{ duration: 0 }}>
      <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label={`${widget.name} options`}><IconDots size={17}/></ActionIcon></Menu.Target>
      <Menu.Dropdown>
        <Menu.Item disabled={!widgets.connected} leftSection={<IconCode size={15}/>} onClick={() => openDetails("setup")}>View launch setup</Menu.Item>
        {status !== "stopped" && <Menu.Item disabled={!widgets.connected} leftSection={<IconTerminal2 size={15}/>} onClick={() => openDetails("logs")}>View logs</Menu.Item>}
        {status !== "stopped" && <Menu.Item disabled={!widgets.connected || status === "stopping"} color="red" leftSection={<IconPlayerStop size={15}/>} onClick={widgets.stop}>Stop {widget.name}</Menu.Item>}
      </Menu.Dropdown>
    </Menu>)}
    {src ? <BrowserPanel name={widget.name} url={src} frameKey={src} active={!!active}/> :
      <div className="grid min-h-0 flex-1 place-content-center p-4 text-center">
        {status === "starting" || status === "stopping" ? <div role="status" className="grid justify-items-center gap-2">
          <Loader size="sm"/><Text size="sm" fw={600}>{status === "starting" ? "Starting" : "Stopping"} {widget.name}…</Text>
        </div> : <div className="grid justify-items-center gap-2">
          {error ? <IconAlertCircle size={23} color="var(--mantine-color-red-6)"/> : <IconLayoutDashboard size={23}/>}
          <Text size="sm" fw={600}>{error ? `${widget.name} couldn’t start` : `${widget.name} is stopped`}</Text>
          {error && <Text size="sm" c="dimmed" role="alert">{error}</Text>}
          <div className="mt-1 flex justify-center gap-2">
            {status !== "ready" && <Button size="compact-sm" disabled={!widgets.connected} onClick={widgets.start}>{error ? "Retry" : `Start ${widget.name}`}</Button>}
            {error && <Button size="compact-sm" variant="default" disabled={!widgets.connected} onClick={() => openDetails("logs")}>View logs</Button>}
          </div>
        </div>}
      </div>}
    <Modal opened={!!dialog && !!active} onClose={() => setDialog(null)} title={dialog?.kind === "setup" ? `${widget.name} launch setup` : `${widget.name} logs`} centered>
      {dialog?.result === undefined ? <Loader size="sm" aria-label="Loading widget details"/> : !dialog.result ? <Text size="sm">Could not load widget details.</Text> : dialog.kind === "setup" ?
        <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 break-all text-sm">
          <dt>Command</dt><dd className="m-0"><code>{dialog.result.command}</code></dd>
          <dt>Directory</dt><dd className="m-0"><code>{dialog.result.cwd}</code></dd>
          <dt>Address</dt><dd className="m-0"><code>{dialog.result.address}</code></dd>
        </dl> : <pre className="m-0 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded bg-(--mantine-color-default-hover) p-2 text-xs">{dialog.result.logs || "No output captured."}</pre>}
    </Modal>
  </>;
}

export function ProjectWidgetPanel(props: PluginSidePanelProps<ReactNode>) {
  const { widget, key, configError, tabs } = useProjectWidgets();
  if (widget) return <WidgetContent key={JSON.stringify([key, widget.id])} widget={widget} {...props}/>;
  if (configError && tabs.activeId) return <Alert color="red" className="m-4">{configError}</Alert>;
  return null;
}
