import { useCallback, useEffect, useState } from "react";
import { tokenUsageContract, type UsageSnapshot } from "../../contract.js";
import { useTokenUsageHost } from "../stores/TokenUsageProvider.js";

export type UsageQuery =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; value: UsageSnapshot };

export function useUsage(): { state: UsageQuery; canRefresh: boolean; refresh(): void } {
  const { request, connected } = useTokenUsageHost();
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<UsageQuery>({ status: "loading" });

  useEffect(() => {
    if (!connected) {
      setState({ status: "loading" });
      return;
    }
    const controller = new AbortController();
    setState({ status: "loading" });
    void (async () => {
      try {
        const result = await request((client) => client.plugin(tokenUsageContract).snapshot({ refresh: revision > 0 }, { signal: controller.signal }));
        if (controller.signal.aborted) return;
        if (result.ok) setState({ status: "ready", value: result.value });
        else setState({ status: "error", message: result.error.message });
      } catch (error) {
        if (!controller.signal.aborted) setState({ status: "error", message: error instanceof Error ? error.message : "Unable to read usage." });
      }
    })();
    return () => controller.abort();
  }, [connected, request, revision]);

  return { state, canRefresh: connected, refresh: useCallback(() => setRevision((value) => value + 1), []) };
}
