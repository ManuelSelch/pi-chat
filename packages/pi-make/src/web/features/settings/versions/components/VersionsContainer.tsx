import { VersionsPanel } from "./VersionsPanel.js";

declare const __PI_CHAT_BUILD__: { chat: string };

export function VersionsContainer() {
  return <VersionsPanel chat={__PI_CHAT_BUILD__.chat} />;
}
