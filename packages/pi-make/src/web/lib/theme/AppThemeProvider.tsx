import type { ReactNode } from "react";
import { MantineProvider, type MantineColorSchemeManager } from "@mantine/core";
import { piChatTheme, piChatVariables } from "./pi-chat-theme.js";

// System-only appearance: never read, persist or subscribe to stored overrides.
const systemColorSchemeManager: MantineColorSchemeManager = {
  get: () => "auto",
  set: () => {},
  subscribe: () => {},
  unsubscribe: () => {},
  clear: () => {},
};

export function AppThemeProvider({ children }: { children: ReactNode }) {
  return <MantineProvider defaultColorScheme="auto" colorSchemeManager={systemColorSchemeManager} theme={piChatTheme} cssVariablesResolver={piChatVariables}>{children}</MantineProvider>;
}
