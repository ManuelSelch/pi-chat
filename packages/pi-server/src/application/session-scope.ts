export interface SessionScopeOptions {
  /** Also match canonical project directories below the given paths. */
  readonly includeDescendants?: boolean;
}

export interface ScopedSession {
  sessionId: string;
  projectPath: string;
  sessionPath?: string;
  saved: boolean;
  status: "idle" | "running" | "blocked";
}

export interface SessionScope {
  sessions: ScopedSession[];
  archiveAndClose<T>(sessionIds: readonly string[], action: () => Promise<T>): Promise<T>;
}
