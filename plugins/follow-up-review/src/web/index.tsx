import { createContext, useContext, type ReactNode } from "react";
import { definePlugin, type PluginSidePanelProps, type PluginUIHost, type PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { IconListDetails } from "@tabler/icons-react";
import { Text } from "@mantine/core";
import { reviewContract } from "../contract.js";
import { ReviewContainer } from "./ReviewContainer.js";

const HostContext = createContext<PluginUIHost | null>(null);
function HostProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  return <HostContext.Provider value={host}>{children}</HostContext.Provider>;
}

function ActiveReview(props: PluginSidePanelProps<ReactNode>) {
  const host = useContext(HostContext);
  if (!host?.activeSessionId) return <Text p="md" size="sm" c="dimmed">Open a worktree session to scan its follow-ups.</Text>;
  return <ReviewContainer key={host.activeSessionId} host={host} sessionId={host.activeSessionId} toolbar={props} />;
}

export const reviewPlugin = definePlugin({
  id: "follow-up-review", provides: [reviewContract],
  web: () => ({ Provider: HostProvider, contributions: [{
    id: "follow-up-review.queue", placement: "side-panel", label: "Follow-up review",
    Icon: () => <IconListDetails size={16} />, Component: ActiveReview,
  }] }),
});
