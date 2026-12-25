import type { ProjectCatalogue, Tab, TabStatus } from "../../../../types/view-types.js";

import type { SessionAction } from "../../actions/utils/session-actions.js";
import { projectSessions } from "../../utils/session-projection.js";

export interface QuickOpenItem {
  kind: "session" | "project" | "worktree" | "projectAction" | "action";
  action?: SessionAction;
  /** Session or project path; also the React key. */
  path: string;
  title: string;
  /** Linked-checkout display label; the conversation title remains searchable. */
  primaryLabel?: string;
  sessionId?: string;
  sessionPath?: string;
  project: string;
  modified: number;
  /** Checkout context, never the session JSONL storage path. */
  projectPath?: string;
  displayPath?: string;
  repositoryPath?: string;
  repositoryName?: string;
  branch?: string;
  detached?: boolean;
  commit?: string;
  messageCount?: number;
  /** Session status indicator; sessions without a live tab are ready. */
  status?: TabStatus | "later";
  /** A session already held by a tab is focused rather than opened twice. */
  isOpen?: boolean;
  latestSessionPath?: string;
  targetPath?: string;
  disabled?: boolean;
}

/** Sessions and checkouts share catalogue metadata; primary checkouts remain projects. */
export function buildQuickOpenItems(catalogue: ProjectCatalogue, tabs: readonly Tab[], actions: readonly SessionAction[] = [], laterPaths: ReadonlySet<string> = new Set()): QuickOpenItem[] {
  const sessions: QuickOpenItem[] = [];
  const projects: QuickOpenItem[] = [];

  for (const project of catalogue.projects) {
    const context = {
      projectPath: project.path,
      displayPath: project.displayPath,
      repositoryPath: project.repositoryPath,
      repositoryName: project.repositoryName,
      branch: project.worktree?.branch,
      detached: project.worktree?.detached,
      commit: project.worktree?.commit,
    };
    projects.push({
      ...context,
      kind: project.worktree && !project.worktree.primary ? "worktree" : "project",
      path: project.path,
      title: project.name,
      project: project.path,
      modified: project.modified,
      latestSessionPath: project.sessions.filter(session => session.archivedAt === undefined).sort((a, b) => b.modified - a.modified)[0]?.path,
    });
  }
  for (const { tab, session, project } of projectSessions(catalogue, tabs)) {
    const path = session?.path ?? `runtime:${tab!.sessionId}`;
    sessions.push({
      kind: "session", path, sessionId: tab?.sessionId, sessionPath: session?.path,
      title: tab?.title ?? session!.title,
      primaryLabel: project?.worktree?.primary === false ? project.worktree.branch?.trim() || undefined : undefined,
      project: project?.name ?? tab!.projectName,
      projectPath: project?.path ?? tab?.projectPath,
      displayPath: project?.displayPath, repositoryPath: project?.repositoryPath,
      repositoryName: project?.repositoryName, branch: project?.worktree?.branch,
      detached: project?.worktree?.detached, commit: project?.worktree?.commit,
      modified: session?.modified ?? Number.MAX_SAFE_INTEGER, messageCount: session?.messageCount,
      status: session && laterPaths.has(session.path) ? "later" : tab?.status ?? "idle",
      isOpen: tab !== undefined,
    });
  }

  return [...sessions, ...projects, ...actions.map((action): QuickOpenItem => ({
    kind: "action", action, path: action.id, title: action.name, project: action.description, modified: 0, disabled: action.disabled,
  }))];
}

export interface QuickOpenQuery {
  kind: "session" | "project" | "worktree" | "action" | undefined;
  text: string;
}

export function parseQuickOpenQuery(query: string): QuickOpenQuery {
  const text = query.trim().toLowerCase();
  const scopes: Record<string, NonNullable<QuickOpenQuery["kind"]>> = { "#": "project", "%": "worktree", "@": "session", "/": "action" };
  const kind = scopes[text.charAt(0)];
  return { kind, text: kind ? text.slice(1).trim() : text };
}

/** A matched folder starts a fresh session; existing sessions are separate results. */
export function folderSearchChoices(items: readonly QuickOpenItem[]): QuickOpenItem[] {
  return items.flatMap(item => {
    if (item.kind !== "project") return [item];
    const context = item.displayPath ?? item.path;
    return [
      {
        ...item,
        kind: "projectAction",
        path: `${item.path}::new-session`,
        title: item.title,
        project: `New session · ${context}`,
        targetPath: item.path,
        disabled: false,
      },
    ];
  });
}

/** One insertion, deletion, replacement, or adjacent transposition. */
function isSingleTypo(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false;
  let index = 0;
  while (index < Math.min(left.length, right.length) && left[index] === right[index]) index++;
  if (left.length === right.length) {
    return left.slice(index + 1) === right.slice(index + 1)
      || (left[index] === right[index + 1] && left[index + 1] === right[index]
        && left.slice(index + 2) === right.slice(index + 2));
  }
  return left.length > right.length
    ? left.slice(index + 1) === right.slice(index)
    : left.slice(index) === right.slice(index + 1);
}

/** Lower is better: exact, prefix, word prefix, substring, abbreviation, typo. */
function matchScore(value: string, needle: string): number | undefined {
  const text = value.toLowerCase();
  if (text === needle) return 0;
  if (text.startsWith(needle)) return 1;
  const words = text.split(/[\s/_.-]+/);
  if (words.some((word) => word.startsWith(needle))) return 2;
  if (text.includes(needle)) return 3;

  let position = -1;
  let gaps = 0;
  for (const character of needle) {
    const next = text.indexOf(character, position + 1);
    if (next === -1) {
      // Avoid overly broad typo matching for tiny queries.
      return needle.length >= 4 && words.some((word) => isSingleTypo(needle, word)) ? 5 : undefined;
    }
    if (position !== -1) gaps += next - position - 1;
    position = next;
  }
  return 4 + gaps / (text.length + 1);
}

function rank(item: QuickOpenItem, needle: string): number | undefined {
  const primary = [item.title, item.action?.alias, ...(item.action?.keywords ?? []), ...(item.kind === "worktree" ? [item.branch] : [])];
  const context = [item.action?.context?.repository, item.action?.context?.branch, item.action?.context?.detail, item.project, item.projectPath, item.displayPath, item.repositoryName, item.repositoryPath, item.branch];
  const scores = [...primary.map((value) => ({ value, penalty: 0 })), ...context.map((value) => ({ value, penalty: 10 }))]
    .flatMap(({ value, penalty }) => {
      if (!value) return [];
      const score = matchScore(value, needle);
      return score === undefined ? [] : [score + penalty];
    });
  return scores.length ? Math.min(...scores) : undefined;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareItems(left: QuickOpenItem, right: QuickOpenItem): number {
  return right.modified - left.modified
    || compareText(left.title, right.title)
    || compareText(left.kind, right.kind)
    || compareText(left.path, right.path);
}

export function rankQuickOpen(items: readonly QuickOpenItem[], query: string, limit = 20): QuickOpenItem[] {
  const { kind, text } = parseQuickOpenQuery(query);
  const candidates = kind ? items.filter((item) => item.kind === kind) : items;

  // Preserve the existing recent-session view; an empty scope lists that type.
  if (!text) {
    return candidates.filter((item) => kind || item.kind === "session")
      .sort(compareItems).slice(0, limit);
  }

  const slashName = kind === "action" && /^\/\S+$/.test(query) ? text : undefined;
  return candidates
    .map((item) => {
      const alias = item.action?.alias;
      const score = slashName && alias?.startsWith(slashName) ? -1 / (1 + alias.length - slashName.length) : rank(item, text);
      return { item, score };
    })
    .filter((entry): entry is { item: QuickOpenItem; score: number } => entry.score !== undefined)
    .sort((left, right) => {
      // Keep folder/action matches prominent, then list every matching session by date.
      const leftSession = left.item.kind === "session";
      const rightSession = right.item.kind === "session";
      if (leftSession !== rightSession) return leftSession ? 1 : -1;
      if (leftSession) return compareItems(left.item, right.item);
      return left.score - right.score || compareItems(left.item, right.item);
    })
    .slice(0, limit)
    .map((entry) => entry.item);
}
