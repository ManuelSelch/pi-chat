import type { PluginComposerContext, PluginComposerContribution, PluginMessageImagesProps } from "./composer.js";
import type { PiClient } from "../client.js";
import type { CancellationSignal } from "../platform.js";

export type CommandPlacement = "menus" | "projects" | "home";
export type PluginUIPlacement = "settings.feature-toggles" | "settings.agent-access" | "side-panel" | "session.header-context" | "session.header-actions";

export interface PluginUIContext {
  readonly view: "home" | "transcript";
}

/** Minimal browser session projection; no application navigation or transcript state. */
export interface PluginSessionSummary {
  readonly sessionId: string;
  readonly status: "idle" | "running" | "blocked";
}

export interface PluginRefreshActionProps {
  readonly label: string;
  readonly retryLabel?: string;
  readonly state?: "idle" | "loading" | "error";
  readonly disabled?: boolean;
  onRefresh(): void;
}

export interface PluginToolbarControls<View> {
  RefreshAction(props: PluginRefreshActionProps): View;
}

export interface PluginSidePanelProps<View> extends PluginToolbarControls<View> {
  /** Whether this mounted contribution currently owns the visible panel. */
  readonly active?: boolean;
  /** Render the returned view in the sidebar toolbar. Start actions precede the tabs; end is the default. */
  renderToolbar(actions: View, placement?: "start" | "end"): View;
}

/** Optional child tabs; the plugin owns their identity, selection, and lifecycle. */
export interface PluginSidePanelTabs {
  readonly tabs: readonly {
    readonly id: string;
    readonly label: string;
    readonly path?: string;
    readonly preview?: boolean;
    /** Focus the tab with arrow keys, but wait for Enter, Space, or a click before invoking select. */
    readonly manualActivation?: boolean;
    readonly indicator?: { readonly tone: "neutral" | "busy" | "success" | "error"; readonly label: string };
  }[];
  readonly activeId: string | null;
  /** Items in the shared + menu. Return false to leave shell selection unchanged. */
  readonly launchers?: readonly { readonly id: string; readonly label: string; run(): boolean | void }[];
  /** Request a one-time reveal of an existing tab in the current session. */
  readonly reveal?: { readonly id: string; readonly token: string } | null;
  select(id: string | null): void;
  close?(id: string): void;
  keep?(id: string): void;
}

export type PluginUIContribution<View> = {
  readonly id: string;
} & ({
  readonly placement: "settings.feature-toggles" | "settings.agent-access";
  Component(): View;
} | {
  readonly placement: "side-panel";
  readonly label: string;
  /** Keep this entry visible without opening it from the plugin menu. */
  readonly pinned?: boolean;
  /** Show contributed tabs directly without a root entry for this contribution. */
  readonly tabOnly?: boolean;
  /** Preserve mounted content while the panel is hidden or another contribution is selected. */
  readonly keepMounted?: boolean;
  useTabs?(): PluginSidePanelTabs;
  readonly available?: (context: PluginUIContext) => boolean;
  Component(props: PluginSidePanelProps<View>): View;
  Icon(): View;
  /** Toolbar actions that only need plugin provider state, not the panel component's local state. */
  Header?(controls: PluginToolbarControls<View>): View;
} | {
  /** Replaces the contextual header fragment; only shown for an active session. */
  readonly placement: "session.header-context";
  Component(): View;
  readonly available?: (context: PluginUIContext) => boolean;
} | {
  /** Appended to the header action group; only shown for an active session. */
  readonly placement: "session.header-actions";
  Component(): View;
  readonly label: string;
  readonly available?: (context: PluginUIContext) => boolean;
});

export interface PluginCommand {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly placements: readonly CommandPlacement[];
  readonly disabled?: boolean;
  readonly keywords?: readonly string[];
  /** Optional slash spelling in the shell launcher, without the leading slash. */
  readonly alias?: string;
  readonly argument?: { label: string; submit(value: string): Promise<void> };
  /** Optional checkout metadata. Search-only context still participates in matching. */
  readonly context?: { repository: string; branch: string; detail?: string; searchOnly?: boolean };
  run(): void;
  /** Open a follow-up that can return to the exact launcher query. */
  runFromSearch?(query: string): void;
}

/** Browser shell capabilities, not access to its controller or feature stores. */
export interface PluginUIHost {
  readonly connected: boolean;
  /** Browser preference scope; absent in hosts without a server endpoint. */
  readonly serverEndpoint?: string;
  /** Optional shell capability for a user-initiated switch. The shell validates, protects drafts and reloads. */
  readonly workspaceConnection?: {
    readonly homeEndpoint: string;
    readonly homeLabel: string;
    /** Null returns home. False means no change or the user cancelled. */
    select(endpoint: string | null): Promise<boolean>;
  };
  /** Selected transcript destination; null outside a session view. */
  readonly activeSessionId: string | null;
  readonly sessions: readonly PluginSessionSummary[];
  readonly projectPath?: string;
  request<T>(invoke: (client: PiClient) => Promise<T>): Promise<T>;
  /** Creates a session and navigates to it; rejection leaves navigation unchanged. */
  createSession(path: string, signal?: CancellationSignal): Promise<string>;
  /** Offers a system folder picker only for a verified shared filesystem. Unavailable permits server browsing; handled includes cancellation. */
  openLocalFolderSession?(initialPath: string | undefined, signal: CancellationSignal): Promise<"unavailable" | "handled">;
  /** Selects an already-open session tab; ignores unknown ids. */
  focusSession(sessionId: string): void;
  /** Prefill only an empty draft, without sending it. */
  seedSessionDraft?(sessionId: string, text: string): void;
  /** Resume a saved conversation, when supported by the shell. */
  openSavedSession?(path: string): void;
  /** Returns focus to the active session composer. */
  focusComposer(): void;
  /** Opens shell search, optionally scoped by an initial query. */
  openQuickSwitcher(query?: string): void;
  useOverlayFocus(opened: boolean): {
    readonly returnFocus: false;
    readonly onExitTransitionEnd: () => void;
  };
}

/** Static metadata plus an action hook that reads the plugin's own context. */
export interface PluginCommandDefinition extends Omit<PluginCommand, "run" | "runFromSearch" | "disabled" | "argument"> {
  useAction(): Pick<PluginCommand, "run" | "runFromSearch" | "disabled" | "keywords" | "context" | "argument">;
}

/** Explicit widget destination and shell capability; no widget-text parsing or host RPC. */
export interface PluginWidgetLinkContext {
  readonly sessionId: string | null;
  readonly url: string;
  readonly applicationOrigin: string;
  /** Opens an available panel by contribution ID, retaining expanded mode. */
  openPanel(id: string): boolean;
}

export interface PluginWidgetLinkAction<View> {
  readonly id: string;
  readonly label: string;
  Icon(): View;
  /** Return null when this destination/session is not supported. */
  useAction(context: PluginWidgetLinkContext): { run(): void } | null;
}

/** A decoded path on the session's server, never the browser filesystem. */
export interface PluginFileLink {
  readonly sessionId: string;
  readonly path: string;
  readonly line?: number;
  readonly endLine?: number;
}

export interface PluginFileLinkContext {
  openPanel(id: string): boolean;
  /** Only a displayed transcript may serve agent requests. */
  viewSessionId?: string | null;
  openBesideChat?(id: string): boolean;
}

export interface PluginUIProviderProps<View> {
  readonly host: PluginUIHost;
  readonly children: View;
}

export interface PluginSessionArchiveOption {
  readonly label: string;
  /** Perform the archive with the chosen option. Return a warning only when the archive succeeded. */
  archive(): Promise<{ warning?: string }>;
}

/** Plain UI composition. View stays generic to keep the SDK React-free. */
export interface PluginUI<View = unknown> {
  Provider(props: PluginUIProviderProps<View>): View;
  readonly commands?: readonly PluginCommandDefinition[];
  /** Refresh contextual command availability when the shell opens its quickswitcher. */
  useRefreshCommands?(): () => void;
  readonly widgetLinkActions?: readonly PluginWidgetLinkAction<View>[];
  /** A plugin-owned file navigation action, bound under its provider. */
  useFileLink?(context: PluginFileLinkContext): ((link: PluginFileLink) => Promise<void>) | null;
  readonly contributions?: readonly PluginUIContribution<View>[];
  /** Keep an unsent plugin draft reachable when closing an otherwise empty view. */
  useDraftPresence?(sessionId: string): boolean;
  /** The shell offers the first available alternative to its default archive, unchecked by default. */
  resolveSessionArchiveOption?(sessionId: string, request: PluginUIHost["request"]): Promise<PluginSessionArchiveOption | null>;
  useComposer?(context: PluginComposerContext): PluginComposerContribution<View>;
  MessageImages?(props: PluginMessageImagesProps): View;
  /** Content rendered by the shell's shared workspace modal. */
  Workspace?(): View;
  useWorkspace?(): { title: string; onClose(): void } | null;
  Overlay?(): View;
  useOverlayOpen?(): boolean;
}
