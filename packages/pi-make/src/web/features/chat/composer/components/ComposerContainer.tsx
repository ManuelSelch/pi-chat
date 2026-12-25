import { useCallback, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useHotkeys } from "@mantine/hooks";
import { argumentContext, applyArgumentCompletion } from "../../../../utils/argument-completion.js";
import { useArgumentCompletion } from "../../../../hooks/use-argument-completion.js";
import { commandQuery, filterCommands, menuItems, type MenuItem } from "../utils/command-menu.js";
import { atHome, visibleError } from "../../../../app/stores/app-state.js";
import { selectComposer } from "../../../../app/stores/chat-selectors.js";
import { useAppController } from "../../../../app/AppControllerContext.js";
import { useSessionActions } from "../../../sessions/actions/stores/SessionActionsProvider.js";
import { useOverlays } from "../../../../app/overlays/OverlayController.js";
import { clearInputIntent } from "../../../../app/keyboard/shortcuts.js";
import { placeWidgets } from "../../../extensions/widgets/utils/widget-placement.js";
import { ComposerView } from "./ComposerView.js";
import { useSessionDrafts } from "../../../sessions/drafts/stores/SessionDraftProvider.js";
import { PluginComposerProvider, useComposerContributions } from "../../../../app/plugins/PluginProvider.js";
import { confirmMessage } from "../utils/confirm-message.js";
import { focusComposer } from "../../../../hooks/composer-focus.js";

interface ComposerContainerProps {
  onHeightChange: (height: number) => void;
  widgetsDocked: boolean;
}

const DEFAULT_FOOTER_HEIGHT = 170;

export function ComposerContainer(props: ComposerContainerProps) {
  const chat = useAppController(selectComposer);
  const draft = useSessionDrafts(chat.app.activeSessionId, chat.state.sessionPath);
  const [sending, setSending] = useState<Record<string, boolean>>({});
  const submitting = sending[draft.key] ?? false;
  return <PluginComposerProvider context={{ sessionId: chat.app.activeSessionId, draftKey: draft.key, enabled: !submitting && !atHome(chat.app) && chat.app.connection === "open" && chat.app.openingTabs === 0 && !!chat.app.activeSessionId && chat.state.prompts.length === 0 }}>
    <ComposerContent {...props} submitting={submitting} setSubmitting={value => setSending(previous => ({ ...previous, [draft.key]: value }))} />
  </PluginComposerProvider>;
}

function ComposerContent({ onHeightChange, widgetsDocked, submitting, setSubmitting }: ComposerContainerProps & { submitting: boolean; setSubmitting(value: boolean): void }) {
  const chat = useAppController(selectComposer);
  const overlays = useOverlays();
  const { actions: sessionActions } = useSessionActions();
  const { app, state } = chat;
  const { input, setInput: saveDraft } = useSessionDrafts(app.activeSessionId, state.sessionPath);
  const contributions = useComposerContributions();
  const references = contributions.flatMap(item => item.references);
  const hasParts = contributions.some(item => item.hasParts);
  const partsBlocked = contributions.some(item => item.blocked);
  const [sendError, setSendError] = useState<{ sessionId: string; message: string } | undefined>();
  const [activeCommand, setActiveCommand] = useState(0);
  const [menuDismissed, setMenuDismissed] = useState(false);
  const [selection, setSelection] = useState({ sessionId: app.activeSessionId, start: 0, end: 0 });
  const [composing, setComposing] = useState(false);
  const pendingCaret = useRef<number | undefined>(undefined);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const home = atHome(app);
  const busy = state.status === "running" || state.status === "aborting";
  const connecting = app.connection === "connecting" && app.tabs.length === 0;
  const loading = app.openingTabs > 0 || !app.activeSessionId;
  const focus = useCallback(() => {
    if (home || loading || overlays.anyOpen || state.prompts.length > 0) return false;
    return focusComposer(composerRef.current);
  }, [home, loading, overlays.anyOpen, state.prompts.length]);

  const footerItems = [
    ...state.footer,
    ...(state.status === "aborting" ? [{ key: "run", text: "stopping…", align: "right" as const, variant: "plain" as const }] : []),
  ];
  const { above: widgetsAbove, below: widgetsBelow } = placeWidgets(
    state.widgets,
    widgetsDocked,
  );
  const canSubmit = !submitting && !loading && state.prompts.length === 0 && (state.status === "idle" || state.status === "running");
  const query = menuDismissed || !canSubmit ? undefined : commandQuery(input);
  const context = canSubmit && !menuDismissed && !composing && !home && !overlays.anyOpen && state.prompts.length === 0 && app.connection === "open" && selection.sessionId === app.activeSessionId
    ? argumentContext(input, selection.start, selection.end, state.actions.commands)
    : undefined;
  const { items: argumentItems } = useArgumentCompletion(app.activeSessionId, input, context, chat.completeCommandArguments);
  const matches: MenuItem[] = query === undefined
    ? argumentItems.map((item) => ({ ...item, kind: "argument" }))
    : filterCommands(menuItems(sessionActions, state.actions.commands), query);
  const disabledItem = (item: MenuItem) => item.kind === "action" && item.disabled === true;
  function nextEnabled(from: number, step: number): number {
    for (let offset = 1; offset <= matches.length; offset++) {
      const index = (from + step * offset + matches.length * 2) % matches.length;
      if (!disabledItem(matches[index]!)) return index;
    }
    return from;
  }
  const clampedCommand = Math.min(activeCommand, Math.max(0, matches.length - 1));
  const activeIndex = matches.length > 0 && disabledItem(matches[clampedCommand]!) ? nextEnabled(clampedCommand, 1) : clampedCommand;

  function setInput(value: string, caret = value.length): void {
    if (loading || state.prompts.length > 0) return;
    saveDraft(value);
    setSelection({ sessionId: app.activeSessionId, start: caret, end: caret });
    pendingCaret.current = caret;
  }

  function changeInput(value: string, start = value.length, end = start): void {
    if (loading || state.prompts.length > 0) return;
    saveDraft(value);
    setSelection({ sessionId: app.activeSessionId, start, end });
    setActiveCommand(0);
    setMenuDismissed(false);
  }

  function selectionChanged(): void {
    // Only slash argument completion depends on caret coordinates. Let the
    // native textarea handle ordinary selection without rerendering it.
    if (!input.startsWith("/")) return;
    const textarea = composerRef.current;
    if (!textarea) return;
    if (selection.sessionId === app.activeSessionId && selection.start === textarea.selectionStart && selection.end === textarea.selectionEnd) return;
    setSelection({ sessionId: app.activeSessionId, start: textarea.selectionStart, end: textarea.selectionEnd });
    setActiveCommand(0);
  }

  useLayoutEffect(() => {
    if (pendingCaret.current === undefined) return;
    focus();
    composerRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = undefined;
  }, [input, selection, focus]);



  useHotkeys(
    [
      ["ctrl+C", () => {
        const hasSelection = Boolean(window.getSelection()?.toString());
        if (clearInputIntent({ hasSelection, input }) === "clear") changeInput("");
      }, { preventDefault: false }],
    ],
    [],
  );

  function runMenuItem(item: MenuItem): void {
    if (disabledItem(item)) return;
    if (item.kind === "argument") {
      if (!context) return;
      const completed = applyArgumentCompletion(input, context, item.value);
      setInput(completed.input, completed.caret);
      setMenuDismissed(true);
      setActiveCommand(0);
      return;
    }
    if (item.kind === "action") {
      setInput("");
      setActiveCommand(0);
      if (item.argument && item.alias) overlays.openQuickSwitcher(`/${item.alias} `);
      else item.run();
      return;
    }
    setInput(`/${item.name} `);
    setMenuDismissed(false);
    setActiveCommand(0);
  }

  function submit(event?: FormEvent): void {
    event?.preventDefault();
    const message = input.trim();
    if ((!message && !hasParts) || app.connection !== "open" || !canSubmit || partsBlocked) return;
    setSendError(undefined);
    if (hasParts && /^[!\/]/.test(message)) {
      setSendError({ sessionId: app.activeSessionId, message: "Send images separately from shell or slash commands." });
      return;
    }
    if (hasParts) {
      const sessionId = app.activeSessionId;
      setSubmitting(true);
      void chat.request(client => confirmMessage(client, sessionId, message, references)).then(() => {
        saveDraft("");
        for (const contribution of contributions) contribution.delivered(references);
      }, (error: unknown) => setSendError({ sessionId, message: error instanceof Error ? error.message : "Unable to send images. Attachments retained." })).finally(() => setSubmitting(false));
      return;
    }
    if (state.status === "running" && message.startsWith("!")) return;
    const localCommand = ({ "/close": "close-session", "/later": "later-session", "/archive": "archive-session" } as const)[message as "/close" | "/later" | "/archive"];
    const localAction = localCommand && sessionActions.find(action => action.id === localCommand);
    if (localCommand) { if (localAction && !localAction.disabled) localAction.run(); }
    else chat.prompt(message);
    setInput("");
    setActiveCommand(0);
    setMenuDismissed(false);
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (composing || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.shiftKey && (event.key === "Enter" || event.key === "Tab")) return;
    if (event.key === "Escape" && (matches.length > 0 || context)) {
      event.preventDefault();
      setMenuDismissed(true);
      return;
    }
    if (matches.length > 0) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActiveCommand(nextEnabled(activeIndex, step));
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        runMenuItem(matches[activeIndex]!);
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  const previousReadiness = useRef({ sessionId: app.activeSessionId, loading });
  useLayoutEffect(() => {
    const previous = previousReadiness.current;
    previousReadiness.current = { sessionId: app.activeSessionId, loading };
    // A phone drawer becoming navigation transfers focus into that navigation.
    // Only a real session/readiness change may override that deliberate focus.
    if (previous.sessionId === app.activeSessionId && previous.loading === loading && document.activeElement?.closest("[data-projects-sidebar]")) return;
    // Readiness/tab changes request focus; overlay exit callbacks finish any
    // request blocked by a still-mounted dialog or its exit transition.
    focus();
  }, [app.activeSessionId, loading, focus]);

  useLayoutEffect(() => {
    const footer = footerRef.current;
    if (!footer) {
      onHeightChange(DEFAULT_FOOTER_HEIGHT);
      return;
    }
    const measure = () => onHeightChange(footer.getBoundingClientRect().height || DEFAULT_FOOTER_HEIGHT);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(footer);
    return () => observer.disconnect();
  }, [home, onHeightChange]);

  return (
    <ComposerView
      model={{
        home,
        connecting,
        loading,
        promptPending: state.prompts.length > 0,
        pendingPrompt: chat.promptPresentation.minimized && chat.promptPresentation.prompt ? {
          title: chat.promptPresentation.prompt.title.split("\n")[0]!,
          reopen: chat.promptPresentation.reopen,
          stop: () => chat.abort(),
          stopDisabled: app.connection !== "open" || state.status === "aborting",
        } : undefined,
        error: sendError?.sessionId === app.activeSessionId ? sendError.message : visibleError(app, state),
        submitting,
        sendDisabled: !canSubmit || app.connection !== "open" || partsBlocked || (!input.trim() && !hasParts),
        attachmentActions: contributions.map((item, index) => <span key={index}>{item.actions}</span>),
        attachmentPreviews: contributions.map((item, index) => <div key={index}>{item.attachments}</div>),
        busy,
        steering: state.status === "running",
        steeringMessages: state.steeringMessages,
        input,
        activeCommand: activeIndex,
        matches,
        footerItems,
        widgetsAbove,
        widgetsBelow,
      }}
      actions={{
        dismissError: () => { setSendError(undefined); chat.dismissError(); },
        acceptFiles: files => contributions.some(item => item.acceptFiles(files)),
        changeInput,
        selectionChanged,
        compositionChanged: setComposing,
        keyDown,
        submit,
        setActiveCommand,
        runMenuItem,
      }}
      footerRef={footerRef}
      composerRef={composerRef}
    />
  );
}
