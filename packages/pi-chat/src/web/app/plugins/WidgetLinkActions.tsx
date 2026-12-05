import { ActionIcon } from "@mantine/core";
import type { ReactNode } from "react";
import type { PluginWidgetLinkAction, PluginWidgetLinkContext } from "@manuelselch/pi-sdk/plugins";
import { usePluginWidgetLinks } from "./PluginProvider.js";
import { useSidePanel } from "./SidePanelProvider.js";

/** Only placement belongs to Chat; labels, availability and actions belong to plugins. */
export function WidgetLinkActions({ url }: { url: string }) {
  const { sessionId, actions } = usePluginWidgetLinks();
  const panel = useSidePanel();
  const context = { sessionId, url, applicationOrigin: window.location.origin, openPanel: panel.openPanel };
  return <>{actions.map(definition => <WidgetLinkAction key={definition.id} definition={definition} context={context}/>)}</>;
}

function WidgetLinkAction({ definition, context }: { definition: PluginWidgetLinkAction<ReactNode>; context: PluginWidgetLinkContext }) {
  const action = definition.useAction(context);
  if (!action) return null;
  return <ActionIcon variant="subtle" color="gray" size="sm" ml={6} style={{ verticalAlign: "middle" }} aria-label={definition.label} onClick={action.run}><definition.Icon/></ActionIcon>;
}
