import { homedir } from "node:os";
import { join } from "node:path";
import { scanStats } from "../vendor/pi-stats/cache.js";
import type { StatsIndex } from "../vendor/pi-stats/types.js";

/** Reads the local Pi session store through the vendored pi-stats scanner and cache. */
export interface SessionScanner {
  scan(refresh: boolean): Promise<StatsIndex>;
}

export function resolveAgentDir(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.PI_CODING_AGENT_DIR;
  return configured && configured.length > 0 ? configured : join(homedir(), ".pi", "agent");
}

export function createSessionScanner(agentDir: string = resolveAgentDir()): SessionScanner {
  let pending: Promise<StatsIndex> | null = null;
  return {
    scan(refresh: boolean): Promise<StatsIndex> {
      if (pending) return pending;
      // A refresh while a scan is running joins it rather than starting a second walk.
      const running = scanStats({ agentDir, force: refresh });
      pending = running.finally(() => { pending = null; });
      return pending;
    },
  };
}
