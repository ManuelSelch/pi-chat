import { ActionIcon, Loader } from "@mantine/core";
import { IconAlertCircle, IconRefresh } from "@tabler/icons-react";
import type { PluginRefreshActionProps } from "@manuelselch/pi-sdk/plugins";

export function ToolbarRefreshAction({ label, retryLabel, state = "idle", disabled, onRefresh }: PluginRefreshActionProps) {
  const busy = state === "loading";
  const failed = state === "error";
  return <ActionIcon size={28} variant="subtle" color={failed ? "red" : "gray"}
    aria-label={failed ? retryLabel ?? label : label} aria-busy={busy || undefined}
    aria-disabled={busy || undefined} disabled={disabled}
    onClick={busy || disabled ? undefined : onRefresh}>
    {busy ? <Loader size={14} color="gray" aria-hidden="true" />
      : failed ? <IconAlertCircle size={16} aria-hidden="true" />
        : <IconRefresh size={16} aria-hidden="true" />}
  </ActionIcon>;
}
