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
