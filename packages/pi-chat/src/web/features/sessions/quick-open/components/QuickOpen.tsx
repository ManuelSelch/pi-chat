import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button, Group, Loader, ScrollArea, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconBolt, IconClockPause, IconFolder, IconFolderPlus, IconGitBranch } from "@tabler/icons-react";
import { InboxStatus } from "../../inbox/components/InboxStatus.js";
import classes from "./QuickOpen.module.css";
import type { ProjectCatalogue, Tab } from "../../../../types/view-types.js";
import { buildQuickOpenItems, folderSearchChoices, parseQuickOpenQuery, rankQuickOpen, type QuickOpenItem } from "../utils/quick-open.js";
import { relativeTime } from "../../../../utils/relative-time.js";
import { usePointerModality } from "../../../../hooks/usePointerModality.js";
import { WorkspaceModal } from "../../../../components/WorkspaceModal.js";

import type { SessionAction } from "../../actions/utils/session-actions.js";
import type { CommandCompletionItem, SlashCommand } from "../../../../../shared/protocol.js";
import { applyArgumentCompletion, argumentContext } from "../../../../utils/argument-completion.js";
import { useArgumentCompletion } from "../../../../hooks/use-argument-completion.js";

const noCommands: readonly SlashCommand[] = [];
const noCompletion = async () => [];

interface QuickOpenProps {
  opened: boolean;
  initialQuery?: string;
  request?: number;
  onClose: () => void;
  onOpenSettings?: () => void;
  resume?: boolean;
  embedded?: boolean;
  catalogue: ProjectCatalogue;
  tabs: readonly Tab[];
  onOpenSession: (path: string) => void;
  onFocusSession: (sessionId: string) => void;
  onOpenProject: (path: string) => void;
  onNewSession: (path: string) => void;
  actions?: readonly SessionAction[];
  piCommands?: readonly SlashCommand[];
  sessionId?: string;
  completeArguments?(sessionId: string, command: string, prefix: string, signal?: AbortSignal): Promise<CommandCompletionItem[]>;
  runPiCommand?(input: string, sessionId: string): void;
  laterPaths?: ReadonlySet<string>;
}

const resultTypes: Record<QuickOpenItem["kind"], string> = { session: "Session", project: "Folder", worktree: "Worktree", projectAction: "Folder action", action: "Action" };
const resultIcons = { project: IconFolder, worktree: IconGitBranch, projectAction: IconFolderPlus, action: IconBolt } as const;
const iconStyle = { flexShrink: 0, color: "var(--mantine-color-dimmed)" } as const;
const scopes = [
  { prefix: "", label: "All", kind: undefined },
  { prefix: "#", label: "# Folders", kind: "project" },
  { prefix: "%", label: "% Worktrees", kind: "worktree" },
  { prefix: "@", label: "@ Sessions", kind: "session" },
  { prefix: "/", label: "/ Actions", kind: "action" },
] as const;

function resultTitle(item: QuickOpenItem): string {
  return item.kind === "worktree" ? item.branch ?? item.title : item.primaryLabel ?? item.title;
}

function actionRowContext(item: QuickOpenItem) {
  const context = item.action?.context;
  return context && !context.searchOnly && (context.repository || context.branch) ? context : undefined;
}

function resultContext(item: QuickOpenItem): string {
  if (item.kind === "action") {
    const context = actionRowContext(item);
    return [context?.repository, context?.branch].filter(Boolean).join(", ");
  }
  if (item.kind === "projectAction") return "New session";
  const checkout = item.branch ?? (item.detached ? `detached at ${item.commit?.slice(0, 7) ?? "unknown commit"}` : undefined);
  const project = item.repositoryName ?? item.project;
  if (item.kind === "session") {
    const conversation = item.primaryLabel && item.title !== "New session" && item.title !== item.primaryLabel ? item.title : undefined;
    return [project, item.primaryLabel ? conversation : checkout, relativeTime(item.modified)].filter(Boolean).join(" · ");
  }
  if (item.kind === "worktree") return [item.repositoryName, item.detached ? checkout : undefined].filter(Boolean).join(" · ");
  return "";
}

/** Reuses the existing session status indicator and snooze icon for Later. */
function SessionIndicator({ status }: { status: QuickOpenItem["status"] }) {
  if (status === "later") return <IconClockPause size={16} aria-hidden="true" style={iconStyle} />;
  return <span style={{ ...iconStyle, display: "inline-flex", justifyContent: "center", width: 16 }}><InboxStatus status={status ?? "idle"} /></span>;
}

/** Scoped entity search and a small set of existing application actions. */
export function QuickOpen({ opened, initialQuery = "", request = 0, onClose, onOpenSettings, resume = false, embedded = false, catalogue, tabs, onOpenSession, onFocusSession, onOpenProject, onNewSession, actions = [], laterPaths, piCommands = noCommands, sessionId = "", completeArguments = noCompletion, runPiCommand }: QuickOpenProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState(false);
  const [continuation, setContinuation] = useState<AbortController>();
  const submitting = useRef(false);
  const operation = useRef(0);
  const returnSearch = useRef<{ query: string; active: number } | undefined>(undefined);
  const completedQuery = useRef<string | undefined>(undefined);
  const owner = useRef(sessionId);
  owner.current = sessionId;
  const commandOwner = useRef(sessionId);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { pointerActive, onPointerMove, reset: resetPointerModality } = usePointerModality();

  // A spaced action prefix is used by contextual app menus, not by Pi slash discovery.
  const nativeActions = (query.startsWith("/ ") ? noCommands : piCommands).filter(command => !actions.some(action => action.alias === command.name)).map((command): SessionAction => ({
    id: `pi:${command.name}`, name: command.name, alias: command.name, description: command.description ?? "",
    run: () => { if (sessionId) runPiCommand?.(`/${command.name}`, sessionId); },
  }));
  const availableActions = [...actions, ...nativeActions];
  const byAlias = new Map(availableActions.filter(action => action.alias).map(action => [action.alias, action]));
  const alias = query.match(/^\/([^\s]+) /)?.[1];
  const command = alias ? byAlias.get(alias) : undefined;
  const extension = command?.id.startsWith("pi:");
  const editing = Boolean(command && (command.argument || extension));
  const checkingContinuation = !!continuation && !continuation.signal.aborted;
  const context = opened && extension && commandOwner.current === sessionId && !pending && !checkingContinuation ? argumentContext(query, selection.start, selection.end, piCommands) : undefined;
  const { items: completions, loading: completionPending } = useArgumentCompletion(sessionId, query, context, completeArguments);
  const completionIndex = Math.min(active, Math.max(0, completions.length - 1));
  const highlighted = completions[completionIndex];
  const selectedCompletion = highlighted && context ? applyArgumentCompletion(query, context, highlighted.value) : undefined;
  const willComplete = !!selectedCompletion && selectedCompletion.input !== query && completedQuery.current !== query;
  const waitingForCompletion = checkingContinuation || (completionPending && completedQuery.current !== query);
  const scopeKind = parseQuickOpenQuery(query).kind;
  const items = buildQuickOpenItems(catalogue, tabs, availableActions, laterPaths);
  const rankedResults = rankQuickOpen(items, query);
  const results = editing ? [] : query.trim() ? folderSearchChoices(rankedResults) : rankedResults;
  // Catalogue snapshots can remove results without a query edit.
  const rawActive = Math.min(active, Math.max(0, results.length - 1));
  const selectedIndex = results[rawActive]?.disabled
    ? results.findIndex((item, index) => index > rawActive && !item.disabled) >= 0
      ? results.findIndex((item, index) => index > rawActive && !item.disabled)
      : results.findIndex(item => !item.disabled)
    : rawActive;
  const emptyText = parseQuickOpenQuery(query).text
    ? `Nothing matches “${query.trim()}”.`
    : scopeKind
      ? `No ${{ session: "sessions", project: "folders", worktree: "worktrees", action: "actions" }[scopeKind]} available.`
      : catalogue.projects.length === 0
        ? "No folders or sessions yet. Open a folder to get started."
        : "No recent sessions. Search or choose a scope.";

  useEffect(() => {
    // Back from Settings preserves the query, scope and active result.
    if (opened && !resume) {
      returnSearch.current = undefined;
      commandOwner.current = owner.current;
      setQuery(initialQuery);
      completedQuery.current = undefined;
      setSelection({ start: initialQuery.length, end: initialQuery.length });
      setFailure("");
      setActive(0);
      resetPointerModality();
    }
  }, [opened, resume, initialQuery, request, resetPointerModality, runPiCommand]);

  useEffect(() => () => { operation.current++; }, [request, opened]);

  useEffect(() => () => { continuation?.abort(); }, [continuation, request, opened, sessionId]);

  useEffect(() => {
    if (!pointerActive) activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [active, pointerActive]);

  function update(value: string, caret = value.length) {
    continuation?.abort();
    if (!editing) commandOwner.current = sessionId;
    completedQuery.current = undefined;
    setQuery(value);
    setSelection({ start: caret, end: caret });
    setActive(0);
    setFailure("");
  }

  function fill(value: string, caret = value.length) {
    update(value, caret);
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input || input.value !== value) return;
      input.focus();
      input.setSelectionRange(caret, caret);
    });
  }

  function close() {
    onClose();
  }

  function acceptCompletion(value: string) {
    if (!context || command?.disabled) return;
    const completion = applyArgumentCompletion(query, context, value);
    const keepCompletion = () => {
      fill(completion.input, completion.caret);
      completedQuery.current = completion.input;
    };
    // Replacing a prefix within existing arguments is an edit, not a submission.
    if (!sessionId || !runPiCommand || !value.trim() || context.end !== query.length) {
      keepCompletion();
      return;
    }
    // Pi advertises a completion provider, not an argument count. Probe beyond the accepted value.
    const prefix = `${value.trimEnd()} `;
    const check = new AbortController();
    setContinuation(check);
    void completeArguments(sessionId, context.commandName, prefix, check.signal).then(items => {
      if (check.signal.aborted || owner.current !== sessionId) return;
      if (items.length === 0) {
        runPiCommand(completion.input.trim(), sessionId);
        close();
      } else if (items.some(item => item.value.startsWith(prefix) && item.value.trimEnd() !== value.trimEnd())) {
        const next = applyArgumentCompletion(query, context, prefix);
        fill(next.input, next.caret);
      } else {
        // A repeated suggestion isn't evidence that the command is ready. Leave Run available.
        keepCompletion();
      }
    }, () => {
      if (!check.signal.aborted && owner.current === sessionId) keepCompletion();
    }).finally(() => setContinuation(current => current === check ? undefined : current));
  }

  function submitCommand() {
    if (!command || command.disabled || submitting.current) return;
    if (commandOwner.current !== sessionId) { setFailure("The active session changed. Choose the command again."); return; }
    if (!command.argument) {
      if (waitingForCompletion) return;
      if (willComplete && highlighted) { acceptCompletion(highlighted.value); return; }
      if (extension && sessionId) { runPiCommand?.(query.trim(), sessionId); close(); }
      return;
    }
    const value = query.slice((alias?.length ?? 0) + 2).trim();
    if (!value) { setFailure(`Enter a ${command.argument.label}.`); return; }
    const generation = operation.current;
    submitting.current = true;
    setPending(true);
    setFailure("");
    void command.argument.submit(value).then(() => {
      if (operation.current === generation) close();
    }, (error: unknown) => {
      if (operation.current === generation && owner.current === sessionId) setFailure(error instanceof Error ? error.message : String(error));
    }).finally(() => { submitting.current = false; setPending(false); });
  }

  function choose(item: QuickOpenItem): void {
    if (item.disabled || pending) return;
    if (item.action?.runFromSearch) {
      const search = query;
      close();
      item.action.runFromSearch(search);
      return;
    }
    if (item.action?.alias && (item.action.argument || (item.action.id.startsWith("pi:") && piCommands.some(entry => entry.name === item.action?.alias && entry.argumentHint)))) {
      beginArguments(item.action.alias);
      return;
    }
    if (item.kind === "action" && item.action?.id === "settings" && onOpenSettings) {
      onOpenSettings();
      return;
    }
    if (item.kind === "session") {
      if (item.sessionId) onFocusSession(item.sessionId);
      else if (item.sessionPath) onOpenSession(item.sessionPath);
    }
    else if (item.kind === "action") item.action?.run();
    else if (item.kind === "projectAction") {
      if (item.targetPath) onNewSession(item.targetPath);
    } else onOpenProject(item.path);
    close();
  }

  function beginArguments(alias: string) {
    returnSearch.current = { query, active: selectedIndex };
    fill(`/${alias} `);
  }

  function backToSearch() {
    const previous = returnSearch.current;
    returnSearch.current = undefined;
    fill(previous?.query ?? "/");
    if (previous) setActive(previous.active);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing) return;
    if (pending) { if (event.key === "Enter" || event.key === "Escape" || event.key === "Tab") { event.preventDefault(); event.stopPropagation(); } return; }
    if (event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      const current = scopes.findIndex(scope => scope.kind === scopeKind);
      const step = event.shiftKey ? -1 : 1;
      const next = scopes[(current + step + scopes.length) % scopes.length]!;
      const search = editing ? returnSearch.current?.query ?? "" : query;
      returnSearch.current = undefined;
      update(`${next.prefix}${search.trim().replace(/^[#%@/]\s*/, "")}`);
      return;
    }
    if (editing) {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); backToSearch(); }
      else if (event.key === "Enter") { event.preventDefault(); submitCommand(); }
      else if (completions.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        completedQuery.current = undefined;
        setActive((completionIndex + (event.key === "ArrowDown" ? 1 : -1) + completions.length) % completions.length);
      }
      return;
    }
    if (results.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      for (let offset = 1; offset <= results.length; offset++) {
        const next = (selectedIndex + step * offset + results.length * 2) % results.length;
        if (!results[next]!.disabled) { setActive(next); break; }
      }
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const item = results[selectedIndex];
      if (item) choose(item);
    }
  }

  const content = (
      <Stack gap="xs" className={pointerActive ? classes.pointerActive : undefined} style={{ minWidth: 0, overflowX: "hidden" }}>
        <TextInput
          ref={inputRef}
          data-autofocus
          aria-label="Search folders, worktrees, sessions and actions"
          placeholder="Search folders, worktrees, sessions and actions…"
          value={query}
          readOnly={pending}
          onChange={(event) => {
            const input = event.currentTarget;
            const value = input.value;
            update(value, input.selectionStart ?? value.length);
          }}
          onSelect={event => {
            const input = event.currentTarget;
            setSelection({ start: input.selectionStart ?? query.length, end: input.selectionEnd ?? query.length });
          }}
          onKeyDown={keyDown}
          variant="unstyled"
          size="md"
          styles={{ input: { paddingInline: "10px" } }}
        />

        <Group gap={4} px={8} aria-label="Search scopes">
          {scopes.map((scope) => (
            <UnstyledButton key={scope.prefix} className={classes.scope} aria-pressed={scope.kind === scopeKind} disabled={pending}
              onClick={() => {
                returnSearch.current = undefined;
                update(scope.prefix);
                inputRef.current?.focus();
              }}>
              {scope.label}
            </UnstyledButton>
          ))}
        </Group>

        {editing && command ? <Stack gap="xs" px={10} pb={6} role="group" aria-label={command.name}>
          {failure && <Text role="alert" size="sm" c="red">{failure}</Text>}
          {context && completions.length > 0 && <ScrollArea.Autosize mah="40vh"><Stack gap={2} role="listbox" aria-label="Command arguments">
            {completions.map((item, index) => <UnstyledButton key={`${item.value}:${index}`} className={classes.row} p="6px 8px" role="option" aria-selected={completionIndex === index}
              onClick={() => acceptCompletion(item.value)}><Text size="sm">{item.label}</Text></UnstyledButton>)}
          </Stack></ScrollArea.Autosize>}
          <Group gap="xs">
            <Text size="xs" c="dimmed">{command.argument ? `<${command.argument.label}>` : piCommands.find(item => item.name === alias)?.argumentHint}</Text>
            {waitingForCompletion && <Loader size="xs" role="status" aria-label="Loading suggestions" />}
            <Button ml="auto" size="compact-sm" onClick={submitCommand} loading={pending} disabled={command.disabled || waitingForCompletion}>{willComplete ? "Complete" : "Run"}</Button>
          </Group>
        </Stack> : <ScrollArea.Autosize
          mah="55vh"
          type="scroll"
          scrollbarSize={6}
          offsetScrollbars="y"
          styles={{ root: { overflowX: "hidden" }, viewport: { overflowX: "hidden", paddingInlineEnd: 8 } }}
        >
          <Stack gap={2} role="listbox" aria-label="Folders, worktrees, sessions and actions" style={{ width: "100%", minWidth: 0, overflowX: "hidden", boxSizing: "border-box" }}>
            {results.length === 0 ? (
              <Text size="sm" c="dimmed" p="8px 12px">{emptyText}</Text>
            ) : null}
            {results.map((item, index) => {
              const actionContext = actionRowContext(item);
              return <UnstyledButton
                key={`${item.kind}:${item.path}`}
                ref={index === selectedIndex ? activeRef : undefined}
                role="option"
                className={classes.row}
                aria-label={[`${resultTypes[item.kind]}: ${resultTitle(item)}`, resultContext(item), item.isOpen ? "Open" : ""].filter(Boolean).join(item.kind === "action" ? ", " : " · ")}
                aria-selected={index === selectedIndex}
                disabled={item.disabled}
                onPointerMove={(event) => onPointerMove(event, index, selectedIndex, setActive)}
                onClick={() => choose(item)}
                p="8px 12px"
              >
                <Group gap="xs" wrap="nowrap" align="center" style={{ width: "100%", minWidth: 0, overflow: "hidden" }}>
                  {(() => {
                    if (item.kind === "session") return <SessionIndicator status={item.status} />;
                    const Icon = resultIcons[item.kind];
                    return <Icon size={16} aria-hidden="true" style={iconStyle} />;
                  })()}
                  {item.kind === "action" ? <Group gap="xs" wrap="nowrap" flex={1} style={{ minWidth: 0 }}>
                    <Text size="sm" maw={actionContext ? "65%" : "100%"} style={{ flexShrink: 0 }} truncate>{resultTitle(item)}</Text>
                    {actionContext && <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
                      {actionContext.repository && <Text size="xs" c="dimmed" truncate>{actionContext.repository}</Text>}
                      {actionContext.branch && <>
                        <IconGitBranch size={13} aria-hidden="true" style={iconStyle} />
                        <Text size="xs" c="dimmed" truncate>{actionContext.branch}</Text>
                      </>}
                    </Group>}
                  </Group> : <Stack gap={1} flex={1} style={{ minWidth: 0, overflow: "hidden" }}>
                    <Text size={item.kind === "projectAction" ? "md" : "sm"} truncate>{resultTitle(item)}</Text>
                    <Text size="xs" c="dimmed" truncate>{resultContext(item)}</Text>
                  </Stack>}
                </Group>
              </UnstyledButton>;
            })}
          </Stack>
        </ScrollArea.Autosize>}
      </Stack>
  );

  const search = <div style={{ padding: 8 }}>{content}</div>;
  if (embedded) return search;
  return <WorkspaceModal opened={opened} onClose={onClose} title="Quick switcher">{search}</WorkspaceModal>;
}
