import { createContext, memo, useContext, useMemo, type ReactNode } from "react";
import { Stack } from "@mantine/core";
import type { CommandPlacement, PluginCommand, PluginCommandDefinition, PluginUIHost, PluginUIPlacement, PluginUIContext, PluginComposerContext, PluginComposerContribution, PluginMessageImagesProps } from "@manuelselch/pi-sdk/plugins";

import type { LoadedPluginUI } from "./load-plugin-ui.js";

interface PluginContextValue {
  plugins: readonly LoadedPluginUI[];
  sessionId: string | null;
  commands: readonly PluginCommand[];
  blocking: boolean;
  hasDraft: boolean;
}
const PluginContext = createContext<PluginContextValue>({ plugins: [], sessionId: null, commands: [], blocking: false, hasDraft: false });

/** Compose UIs validated by loadPluginUIs before reading their command/overlay context.
 * Memoization only skips unrelated shell renders; it is not needed for correctness.
 */
export const PluginProvider = memo(function PluginProvider({ plugins, host, children }: { plugins: readonly LoadedPluginUI[]; host: PluginUIHost; children: ReactNode }) {
  const bound = plugins.reduceRight<ReactNode>((content, plugin) =>
    <PluginBindings key={plugin.id} plugin={plugin} sessionId={host.activeSessionId ?? ""}>{content}</PluginBindings>, children);
  const provided = plugins.reduceRight<ReactNode>((content, plugin) =>
    <plugin.ui.Provider key={plugin.id} host={host}>{content}</plugin.ui.Provider>, bound);
  return <PluginContext.Provider value={{ plugins, sessionId: host.activeSessionId, commands: [], blocking: false, hasDraft: false }}>{provided}</PluginContext.Provider>;
});

function PluginBindings({ plugin, sessionId, children }: { plugin: LoadedPluginUI; sessionId: string; children: ReactNode }) {
  const content = plugin.ui.useDraftPresence ? <DraftPresenceBinding useDraftPresence={plugin.ui.useDraftPresence} sessionId={sessionId}>{children}</DraftPresenceBinding> : children;
  const bound = (plugin.ui.commands ?? []).reduceRight<ReactNode>((content, command) =>
    <CommandBinding key={command.id} command={command}>{content}</CommandBinding>, content);
  return plugin.ui.useOverlayOpen
    ? <OverlayBinding useOverlayOpen={plugin.ui.useOverlayOpen}>{bound}</OverlayBinding>
    : bound;
}

function DraftPresenceBinding({ useDraftPresence, sessionId, children }: { useDraftPresence: (sessionId: string) => boolean; sessionId: string; children: ReactNode }) {
  const parent = useContext(PluginContext);
  const hasDraft = useDraftPresence(sessionId);
  return <PluginContext.Provider value={{ ...parent, hasDraft: parent.hasDraft || hasDraft }}>{children}</PluginContext.Provider>;
}

export function usePluginWidgetLinks() {
  const { plugins, sessionId } = useContext(PluginContext);
  return { sessionId, actions: plugins.flatMap(plugin => plugin.ui.widgetLinkActions ?? []) };
}

export function usePluginFileLink() {
  return useContext(PluginContext).plugins.find(plugin => plugin.ui.useFileLink)?.ui.useFileLink;
}

export function usePluginDraftPresence(): boolean { return useContext(PluginContext).hasDraft; }

function OverlayBinding({ useOverlayOpen, children }: { useOverlayOpen: () => boolean; children: ReactNode }) {
  const parent = useContext(PluginContext);
  const opened = useOverlayOpen();
  return <PluginContext.Provider value={{ ...parent, blocking: parent.blocking || opened }}>{children}</PluginContext.Provider>;
}

function CommandBinding({ command, children }: { command: PluginCommandDefinition; children: ReactNode }) {
  const parent = useContext(PluginContext);
  const { useAction, ...metadata } = command;
  const action = useAction();
  const bound = { ...metadata, ...action, run: () => { if (!action.disabled) action.run(); } };
  return <PluginContext.Provider value={{ ...parent, commands: [...parent.commands, bound] }}>{children}</PluginContext.Provider>;
}

export function usePluginSidePanels(context: PluginUIContext) {
  const { plugins } = useContext(PluginContext);
  return useMemo(() => plugins.flatMap(plugin => plugin.ui.contributions ?? []).filter(item => item.placement === "side-panel").filter(item => item.available?.(context) ?? true), [plugins, context.view]);
}

export function usePluginCommands(placement: CommandPlacement): readonly PluginCommand[] {
  const { commands } = useContext(PluginContext);
  return useMemo(() => commands.filter(command => command.placements.includes(placement)), [commands, placement]);
}

export function usePluginOverlayOpen(): boolean {
  return useContext(PluginContext).blocking;
}

export function PluginOverlayOutlet() {
  return <>{useContext(PluginContext).plugins.map(plugin => plugin.ui.Overlay ? <plugin.ui.Overlay key={plugin.id} /> : null)}</>;
}

const ComposerContext = createContext<readonly PluginComposerContribution<ReactNode>[]>([]);

/** Hooks are mounted as ordinary components beneath their owning providers. */
export function PluginComposerProvider({ context, children }: { context: PluginComposerContext; children: ReactNode }) {
  const { plugins } = useContext(PluginContext);
  return <ComposerContext.Provider value={[]}>{plugins.reduceRight<ReactNode>((content, plugin) => plugin.ui.useComposer
    ? <ComposerBinding key={plugin.id} useComposer={plugin.ui.useComposer} context={context}>{content}</ComposerBinding>
    : content, children)}</ComposerContext.Provider>;
}

function ComposerBinding({ useComposer, context, children }: { useComposer: NonNullable<LoadedPluginUI["ui"]["useComposer"]>; context: PluginComposerContext; children: ReactNode }) {
  const parent = useContext(ComposerContext);
  const contribution = useComposer(context);
  return <ComposerContext.Provider value={[...parent, contribution]}>{children}</ComposerContext.Provider>;
}

export function useComposerContributions() { return useContext(ComposerContext); }

export function PluginMessageImages(props: PluginMessageImagesProps) {
  const { plugins } = useContext(PluginContext);
  const renderer = plugins.find(plugin => plugin.ui.MessageImages)?.ui.MessageImages;
  if (!renderer) return <span>{props.images.length === 1 ? "Attached image" : "Attached images"}</span>;
  const Renderer = renderer;
  return <Renderer {...props} />;
}

/** The shell owns feature-toggle spacing; contributed controls own their state. */
export function PluginUIOutlet({ placement }: { placement: PluginUIPlacement }) {
  const { plugins } = useContext(PluginContext);
  const contributions = plugins.flatMap(plugin => plugin.ui.contributions ?? []).filter(item => item.placement === placement);
  if (!contributions.length) return null;
  return <Stack gap="sm" mt="sm">{contributions.map(item => <item.Component key={item.id} />)}</Stack>;
}
