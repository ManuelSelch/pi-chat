import { Component, createContext, memo, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { CommandPlacement, PluginCommand, PluginCommandDefinition, PluginUI, PluginUIHost, PluginUIPlacement, PluginUIContext, PluginComposerContext, PluginComposerContribution, PluginMessageImagesProps, PluginWidgetLinkAction, PluginWidgetLinkContext, PluginFileLink, PluginFileLinkContext, PluginSidePanelProps, PluginSidePanelTabs, PluginSessionArchiveOption } from "@manuelselch/pi-sdk/plugins";
import type { LoadedPluginUI } from "./load-plugin-ui.js";
import { Bridge, BridgeOutlet, BridgePortals, Channel, useChannel } from "./plugin-bridge.js";

interface Published {
  commands: readonly PluginCommand[];
  refreshCommands?: () => void;
  blocking: boolean;
  workspace: { title: string; onClose(): void } | null;
  drafts: ReadonlySet<string>;
  panelTabs: ReadonlyMap<string, { sessionId: string | null; tabs: PluginSidePanelTabs }>;
  failed: boolean;
}
class Activation {
  active = true;
  mounted = false;
  readonly bridge = new Bridge();
  readonly state = new Channel<Published>({ commands: [], blocking: false, workspace: null, drafts: new Set(), panelTabs: new Map(), failed: false });
  patch(value: Partial<Published>) { this.state.set({ ...this.state.read(), ...value }); }
  contributions;
  constructor(public plugin: LoadedPluginUI) {
    this.contributions = this.bindContributions(plugin);
  }
  bindContributions(plugin: LoadedPluginUI) {
    return (plugin.ui.contributions ?? []).map(item => item.placement === "side-panel"
      // SDK component field names are PascalCase.
      // eslint-disable-next-line @typescript-eslint/naming-convention
      ? { ...item, Component: this.bindSidePanel(item.Component), Icon: this.bind(item.Icon), Header: item.Header ? this.bindSidePanel(item.Header) : undefined }
      // eslint-disable-next-line @typescript-eslint/naming-convention
      : { ...item, Component: this.bind(item.Component) });
  }
  bindSidePanel(renderer: (props: PluginSidePanelProps<ReactNode>) => ReactNode) {
    const bridge = this.bridge;
    const Renderer = renderer;
    return function BoundSidePanel({ active, renderToolbar, RefreshAction }: PluginSidePanelProps<ReactNode>) {
      const render = useCallback(() => <Renderer active={active} renderToolbar={renderToolbar} RefreshAction={RefreshAction} />, [active, renderToolbar, RefreshAction]);
      return <BridgeOutlet bridge={bridge} render={render} />;
    };
  }
  bind(renderer: () => ReactNode) {
    const bridge = this.bridge;
    const Renderer = renderer;
    const render = () => <Renderer />;
    return function Bound() {
      return <BridgeOutlet bridge={bridge} render={render} />;
    };
  }
}
interface Slot { activation: Activation; active: boolean; }
const PluginContext = createContext<{ slots: readonly Slot[]; sessionId: string | null; request?: PluginUIHost["request"] }>({ slots: [], sessionId: null });

export const PluginProvider = memo(function PluginProvider({ plugins, host, children, onPluginError }: {
  plugins: readonly LoadedPluginUI[]; host: PluginUIHost; children: ReactNode; onPluginError?(id: string): void;
}) {
  const cache = useRef(new Map<string, Activation>());
  const previousSlots = useRef<readonly Slot[]>([]);
  let declarationsChanged = false;
  const candidateSlots = plugins.map(plugin => {
    const key = JSON.stringify([plugin.id, plugin.generation ?? 0]);
    let activation = cache.current.get(key);
    if (!activation) { activation = new Activation(plugin); cache.current.set(key, activation); }
    else if (activation.plugin.ui !== plugin.ui) {
      declarationsChanged = true;
      activation.contributions = activation.bindContributions(plugin);
      activation.plugin = plugin;
    }
    activation.active = plugin.active !== false;
    return { activation, active: activation.active };
  });
  const slots = !declarationsChanged && previousSlots.current.length === candidateSlots.length && candidateSlots.every((slot, index) => slot.activation === previousSlots.current[index]?.activation && slot.active === previousSlots.current[index]?.active) ? previousSlots.current : candidateSlots;
  previousSlots.current = slots;
  const context = useMemo(() => ({ slots, sessionId: host.activeSessionId, request: host.request }), [slots, host.activeSessionId, host.request]);
  useLayoutEffect(() => {
    for (const [key, activation] of cache.current)
      if (!slots.some(slot => slot.activation === activation)) cache.current.delete(key);
  });
  return <PluginContext.Provider value={context}>
    {slots.map(({ activation, active }) => <PluginBoundary key={JSON.stringify([activation.plugin.id, activation.plugin.generation ?? 0])} activation={activation} onPluginError={onPluginError}>
      {active && activation.plugin.css && <style>{activation.plugin.css}</style>}
      <activation.plugin.ui.Provider host={host}><PluginBindings activation={activation} host={host} active={active} /></activation.plugin.ui.Provider>
    </PluginBoundary>)}
    {children}
  </PluginContext.Provider>;
});

class PluginBoundary extends Component<{ activation: Activation; onPluginError?: (id: string) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() {
    this.props.activation.patch({ failed: true, commands: [], blocking: false, workspace: null });
    this.props.onPluginError?.(this.props.activation.plugin.id);
  }
  render() { return this.state.failed ? null : this.props.children; }
}
function PluginBindings({ activation, host, active }: { activation: Activation; host: PluginUIHost; active: boolean }) {
  const { ui } = activation.plugin;
  useLayoutEffect(() => {
    activation.mounted = true;
    return () => { activation.mounted = false; };
  }, [activation]);
  const sessions = [...new Set([...host.sessions.map(session => session.sessionId), ...(host.activeSessionId ? [host.activeSessionId] : [])])];
  return <>
    {(ui.commands ?? []).map(command => <CommandBinding key={command.id} activation={activation} command={command} />)}
    {ui.useRefreshCommands && <CommandRefreshBinding activation={activation} useRefreshCommands={ui.useRefreshCommands} />}
    {ui.Workspace && ui.useWorkspace && <WorkspaceBinding activation={activation} active={active} useWorkspace={ui.useWorkspace} />}
    {ui.useOverlayOpen && <OverlayBinding activation={activation} useOverlayOpen={ui.useOverlayOpen} />}
    {ui.useDraftPresence && sessions.map(id => <DraftBinding key={id} activation={activation} sessionId={id} useDraftPresence={ui.useDraftPresence!} />)}
    {active && activation.contributions.map(item => item.placement === "side-panel" && item.useTabs &&
      <PanelTabsBinding key={item.id} id={item.id} activation={activation} sessionId={host.activeSessionId} useTabs={item.useTabs} />)}
    {active && <BridgePortals bridge={activation.bridge} />}
  </>;
}
function PanelTabsBinding({ activation, id, sessionId, useTabs }: { activation: Activation; id: string; sessionId: string | null; useTabs(): PluginSidePanelTabs }) {
  const tabs = useTabs();
  useLayoutEffect(() => {
    const current = activation.state.read().panelTabs;
    const previous = current.get(id);
    if (previous?.tabs !== tabs || previous.sessionId !== sessionId)
      activation.patch({ panelTabs: new Map(current).set(id, { sessionId, tabs }) });
  }, [activation, id, sessionId, tabs]);
  useLayoutEffect(() => () => {
    const next = new Map(activation.state.read().panelTabs);
    if (next.delete(id)) activation.patch({ panelTabs: next });
  }, [activation, id]);
  return null;
}
function CommandBinding({ activation, command }: { activation: Activation; command: PluginCommandDefinition }) {
  const action = command.useAction();
  const latest = useRef(action);
  const argumentLabel = action.argument?.label;
  const opensFromSearch = !!action.runFromSearch;
  useLayoutEffect(() => { latest.current = action; });
  useLayoutEffect(() => {
    const available = () => activation.active && activation.mounted && !activation.state.read().failed && !latest.current.disabled;
    const argument = argumentLabel === undefined ? undefined : {
      label: argumentLabel,
      submit: (value: string) => {
        if (!available() || !latest.current.argument) return Promise.reject(new Error("This action is no longer available."));
        return latest.current.argument.submit(value);
      },
    };
    const bound = { ...command, keywords: action.keywords ?? command.keywords, context: action.context ?? command.context, disabled: action.disabled, argument, run: () => { if (available()) latest.current.run(); },
      runFromSearch: opensFromSearch ? (query: string) => { if (available()) latest.current.runFromSearch?.(query); } : undefined };
    activation.patch({ commands: [...activation.state.read().commands.filter(item => item.id !== command.id), bound] });
    return () => activation.patch({ commands: activation.state.read().commands.filter(item => item.id !== command.id) });
  }, [activation, command, action.disabled, action.keywords, action.context, argumentLabel, opensFromSearch]);
  return null;
}
function CommandRefreshBinding({ activation, useRefreshCommands }: { activation: Activation; useRefreshCommands: NonNullable<PluginUI["useRefreshCommands"]> }) {
  const refresh = useRefreshCommands();
  const latest = useRef(refresh);
  useLayoutEffect(() => { latest.current = refresh; });
  useLayoutEffect(() => {
    activation.patch({ refreshCommands: () => { if (activation.active && activation.mounted && !activation.state.read().failed) latest.current(); } });
    return () => activation.patch({ refreshCommands: undefined });
  }, [activation]);
  return null;
}
function WorkspaceBinding({ activation, active, useWorkspace }: { activation: Activation; active: boolean; useWorkspace: NonNullable<PluginUI["useWorkspace"]> }) {
  const workspace = useWorkspace();
  const title = workspace?.title;
  const onClose = workspace?.onClose;
  useLayoutEffect(() => {
    if (!active) onClose?.();
    activation.patch({ workspace: active && title !== undefined && onClose ? { title, onClose } : null });
    return () => activation.patch({ workspace: null });
  }, [activation, active, title, onClose]);
  return null;
}
function OverlayBinding({ activation, useOverlayOpen }: { activation: Activation; useOverlayOpen(): boolean }) {
  const blocking = useOverlayOpen();
  useLayoutEffect(() => { activation.patch({ blocking }); return () => activation.patch({ blocking: false }); }, [activation, blocking]);
  return null;
}
function DraftBinding({ activation, sessionId, useDraftPresence }: { activation: Activation; sessionId: string; useDraftPresence(id: string): boolean }) {
  const present = useDraftPresence(sessionId);
  useLayoutEffect(() => {
    const drafts = new Set(activation.state.read().drafts);
    if (present) drafts.add(sessionId);
    else drafts.delete(sessionId);
    activation.patch({ drafts });
    return () => { const next = new Set(activation.state.read().drafts); next.delete(sessionId); activation.patch({ drafts: next }); };
  }, [activation, sessionId, present]);
  return null;
}

/** One subscription for the shell, independent of root and portal request channels. */
function usePlugins() {
  const context = useContext(PluginContext);
  const store = useMemo(() => {
    const channel = new Channel(context.slots.map(slot => ({ ...slot, state: slot.activation.state.read() })));
    return { channel, subscribe(listener: () => void) {
      const update = () => channel.set(context.slots.map(slot => ({ ...slot, state: slot.activation.state.read() })));
      const cleanups = context.slots.map(slot => slot.activation.state.subscribe(update));
      const unsubscribe = channel.subscribe(listener);
      update();
      return () => { unsubscribe(); cleanups.forEach(cleanup => cleanup()); };
    } };
  }, [context]);
  // Subscribe directly so publication between render and commit is observed.
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  const state = useSyncExternalStore(subscribe, store.channel.read, store.channel.read);
  return { ...context, all: state, available: state.filter(slot => slot.active && !slot.state.failed) };
}

type FileLinkAction = (link: PluginFileLink) => Promise<void>;

/** The first available plugin that navigates a decoded server path; the shell owns no file state. */
export function usePluginFileLinkTarget() {
  return usePlugins().available.map(slot => slot.activation).find(activation => activation.plugin.ui.useFileLink);
}

/** The plugin hook runs under its own provider; the shell supplies panel navigation and receives the action. */
export function PluginFileLinkBridge({ useFileLink, context, publish }: { useFileLink: NonNullable<PluginUI<ReactNode>["useFileLink"]>; context: PluginFileLinkContext; publish(action: FileLinkAction | null): void }) {
  const action = useFileLink(context);
  useLayoutEffect(() => { publish(action); return () => publish(null); }, [publish, action]);
  return null;
}
export function usePluginCommands(placement: CommandPlacement): readonly PluginCommand[] {
  return usePlugins().available.flatMap(({ activation, state }) => (activation.plugin.ui.commands ?? []).flatMap(definition => {
    const command = state.commands.find(item => item.id === definition.id);
    return command?.placements.includes(placement) ? [command] : [];
  }));
}
export function usePluginSessionArchiveOption() {
  const { available, request } = usePlugins();
  if (!request || !available.some(({ activation }) => activation.plugin.ui.resolveSessionArchiveOption)) return undefined;
  return async (sessionId: string): Promise<PluginSessionArchiveOption | null> => {
    for (const { activation } of available) {
      const resolve = activation.plugin.ui.resolveSessionArchiveOption;
      const isActive = () => activation.active && activation.mounted && !activation.state.read().failed;
      if (!resolve || !isActive()) continue;
      let option: PluginSessionArchiveOption | null;
      try { option = await resolve(sessionId, request); }
      catch { continue; }
      if (!option || !isActive()) continue;
      return { label: option.label, archive: async () => {
        if (!isActive()) throw new Error("The selected archive option is no longer available.");
        return option.archive();
      } };
    }
    return null;
  };
}

export function usePluginCommandRefreshers() { return usePlugins().available.flatMap(slot => slot.state.refreshCommands ? [slot.state.refreshCommands] : []); }
export function usePluginOverlayOpen() { return usePlugins().available.some(slot => slot.state.blocking || slot.state.workspace); }
/** Metadata and content remain bound to the same live plugin activation. */
export function usePluginWorkspace() {
  const slot = usePlugins().available.find(slot => slot.state.workspace && slot.activation.plugin.ui.Workspace);
  if (!slot?.state.workspace) return null;
  const activation = slot.activation;
  return { ...slot.state.workspace, onClose: () => {
    if (activation.active && activation.mounted && !activation.state.read().failed) activation.state.read().workspace?.onClose();
  }, content: <PluginRender activation={activation} render={() => {
    const Workspace = activation.plugin.ui.Workspace!;
    return <Workspace />;
  }} /> };
}
export function usePluginDraftPresence() { const { all, sessionId } = usePlugins(); return !!sessionId && all.some(slot => slot.state.drafts.has(sessionId)); }
/** Plugin IDs owning drafts in any host session, including suspended activations. */
export function usePluginDraftIds(): readonly string[] { return usePlugins().all.filter(slot => slot.state.drafts.size > 0).map(slot => slot.activation.plugin.id); }
export function usePluginHasDraft(id: string): boolean { return usePluginDraftIds().includes(id); }
export function usePluginSessionId() { return useContext(PluginContext).sessionId; }
/** First header context replaces the default branch/title fragment; absent means fall back. */
export function usePluginHeaderContext() {
  const { sessionId, available } = usePlugins();
  return available.flatMap(slot => slot.activation.contributions)
    .filter(item => item.placement === "session.header-context")
    .filter(item => item.available?.({ view: sessionId ? "transcript" : "home" }) ?? true);
}
/** Header actions append to the existing action group for an active session. */
export function usePluginHeaderActions() {
  const { sessionId, available } = usePlugins();
  return available.flatMap(slot => slot.activation.contributions)
    .filter(item => item.placement === "session.header-actions")
    .filter(item => item.available?.({ view: sessionId ? "transcript" : "home" }) ?? true);
}
export function usePluginSidePanels(context: PluginUIContext) {
  const { available, sessionId } = usePlugins();
  return available.flatMap(({ activation, state }) => activation.contributions
    .filter(item => item.placement === "side-panel")
    .filter(item => item.available?.(context) ?? true)
    .map(item => {
      const published = state.panelTabs.get(item.id);
      return { ...item, tabs: published?.sessionId === sessionId ? published.tabs : undefined };
    }));
}
export function usePluginWidgetLinks() {
  const { sessionId, available } = usePlugins();
  return { sessionId, actions: available.flatMap(slot => slot.activation.plugin.ui.widgetLinkActions ?? []) };
}
export function PluginWidgetLinkBridge({ definition, context, render }: { definition: PluginWidgetLinkAction<ReactNode>; context: PluginWidgetLinkContext; render: (definition: PluginWidgetLinkAction<ReactNode>, context: PluginWidgetLinkContext) => ReactNode }) {
  const slot = usePlugins().available.find(slot => slot.activation.plugin.ui.widgetLinkActions?.includes(definition));
  const content = useCallback(() => render(definition, context), [render, definition, context]);
  return slot ? <BridgeOutlet bridge={slot.activation.bridge} render={content} /> : null;
}
function PluginRender({ activation, render }: { activation: Activation; render: () => ReactNode }) { return <BridgeOutlet bridge={activation.bridge} render={render} />; }
export function PluginOverlayOutlet() {
  return <>{usePlugins().available.map(({ activation }) => {
    const Overlay = activation.plugin.ui.Overlay;
    return Overlay ? <PluginRender key={activation.plugin.id} activation={activation} render={() => <Overlay />} /> : null;
  })}</>;
}
export function PluginUIOutlet({ placement, fallback = null }: { placement: Exclude<PluginUIPlacement, "side-panel">; fallback?: ReactNode }) {
  const contributions = usePlugins().available.flatMap(slot => slot.activation.contributions)
    .filter(item => item.placement !== "side-panel")
    .filter(item => item.placement === placement);
  return contributions.length ? <>{contributions.map(item => <item.Component key={item.id} />)}</> : fallback;
}
export function PluginMessageImages(props: PluginMessageImagesProps) {
  const slot = usePlugins().available.find(slot => slot.activation.plugin.ui.MessageImages);
  if (!slot) return <span>{props.images.length === 1 ? "Attached image" : "Attached images"}</span>;
  const Renderer = slot.activation.plugin.ui.MessageImages!;
  return <PluginRender activation={slot.activation} render={() => <Renderer {...props} />} />;
}

const ComposerContext = createContext<readonly PluginComposerContribution<ReactNode>[]>([]);
export function PluginComposerProvider({ context, children }: { context: PluginComposerContext; children: ReactNode }) {
  const { available } = usePlugins();
  const [channel] = useState(() => new Channel<ReadonlyMap<Activation, PluginComposerContribution<ReactNode>>>(new Map()));
  const values = useChannel(channel);
  const { sessionId, draftKey, enabled } = context;
  const stableContext = useMemo(() => ({ sessionId, draftKey, enabled }), [sessionId, draftKey, enabled]);
  return <ComposerContext.Provider value={available.flatMap(slot => { const value = values.get(slot.activation); return value ? [value] : []; })}>
    {available.filter(slot => slot.activation.plugin.ui.useComposer).map(({ activation }) => <ComposerRequest key={activation.plugin.id} activation={activation} context={stableContext} channel={channel} />)}
    {children}
  </ComposerContext.Provider>;
}
function ComposerRequest({ activation, context, channel }: { activation: Activation; context: PluginComposerContext; channel: Channel<ReadonlyMap<Activation, PluginComposerContribution<ReactNode>>> }) {
  const render = useCallback(() => <ComposerBinding activation={activation} context={context} channel={channel} />, [activation, context, channel]);
  return <BridgeOutlet bridge={activation.bridge} render={render} />;
}
function ComposerBinding({ activation, context, channel }: { activation: Activation; context: PluginComposerContext; channel: Channel<ReadonlyMap<Activation, PluginComposerContribution<ReactNode>>> }) {
  const contribution = activation.plugin.ui.useComposer!(context);
  const { channels, actions: Actions, attachments: Attachments } = useMemo(() => {
    const channels = { actions: new Channel<ReactNode>(null), attachments: new Channel<ReactNode>(null) };
    return {
      channels,
      actions: activation.bind(() => <LiveContribution channel={channels.actions}/>),
      attachments: activation.bind(() => <LiveContribution channel={channels.attachments}/>),
    };
  }, [activation]);
  useLayoutEffect(() => {
    channels.actions.set(contribution.actions);
    channels.attachments.set(contribution.attachments);
    const next = new Map(channel.read());
    next.set(activation, { ...contribution, actions: <Actions />, attachments: <Attachments /> });
    channel.set(next);
  });
  useLayoutEffect(() => () => { const next = new Map(channel.read()); next.delete(activation); channel.set(next); }, [activation, channel]);
  return null;
}
function LiveContribution({ channel }: { channel: Channel<ReactNode> }) { return useChannel(channel); }
export function useComposerContributions() { return useContext(ComposerContext); }
