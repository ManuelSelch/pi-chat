import { AppShell, Group } from "@mantine/core";
import type { ReactNode } from "react";

export const WORKSPACE_HEADER_HEIGHT = 58;

interface WorkspaceHeaderProps {
  children: ReactNode;
  className?: string;
}

export function WorkspaceHeader({ children, className }: WorkspaceHeaderProps) {
  return <AppShell.Header className={className} role="banner">
    <Group h={WORKSPACE_HEADER_HEIGHT} px={{ base: "xs", sm: "lg" }} gap="sm" wrap="nowrap">
      {children}
    </Group>
  </AppShell.Header>;
}
