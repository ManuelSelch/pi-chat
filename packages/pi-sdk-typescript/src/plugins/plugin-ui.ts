import type { PluginComposerContext, PluginComposerContribution, PluginMessageImagesProps } from "./composer.js";
import type { PiClient } from "../client.js";
import type { CancellationSignal } from "../platform.js";

export type CommandPlacement = "menus" | "projects";
export type PluginUIPlacement = "settings.feature-toggles" | "side-panel" | "session.header-context" | "session.header-actions";

export interface PluginUIContext {
  readonly view: "home" | "transcript";
}

/** Minimal browser session projection; no application navigation or transcript state. */
export interface PluginSessionSummary {
  readonly sessionId: string;
  readonly status: "idle" | "running" | "blocked";
}

export type PluginUIContribution<View> = {
  readonly id: string;
  Component(): View;
} & ({
  readonly placement: "settings.feature-toggles";
} | {
  readonly placement: "side-panel";
  readonly label: string;
  readonly available?: (context: PluginUIContext) => boolean;
  Icon(): View;
  /** Actions rendered beside the selected panel's tabs, or alone for a single panel. */
  Header?(): View;
} | {
  /** Replaces the contextual header fragment; only shown for an active session. */
  readonly placement: "session.header-context";
  readonly available?: (context: PluginUIContext) => boolean;
} | {
  /** Appended to the header action group; only shown for an active session. */
  readonly placement: "session.header-actions";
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
  readonly context?: { repository: string; branch: string; detail?: string };
  run(): void;
}

/** Browser shell capabilities, not access to its controller or feature stores. */
export interface PluginUIHost {
  readonly connected: boolean;
  /** Selected transcript destination; null outside a session view. */
  readonly activeSessionId: string | null;
  readonly sessions: readonly PluginSessionSummary[];
  readonly projectPath?: string;
  request<T>(invoke: (client: PiClient) => Promise<T>): Promise<T>;
  /** Creates a session and navigates to it; rejection leaves navigation unchanged. */
  createSession(path: string, signal?: CancellationSignal): Promise<string>;
  /** Selects an already-open session tab; ignores unknown ids. */
  focusSession(sessionId: string): void;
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
export interface PluginCommandDefinition extends Omit<PluginCommand, "run" | "disabled"> {
  useAction(): Pick<PluginCommand, "run" | "disabled" | "keywords" | "context">;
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
}

export interface PluginUIProviderProps<View> {
  readonly host: PluginUIHost;
  readonly children: View;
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
  useComposer?(context: PluginComposerContext): PluginComposerContribution<View>;
  MessageImages?(props: PluginMessageImagesProps): View;
  /** Content rendered by the shell's shared workspace modal. */
  Workspace?(): View;
  useWorkspace?(): { title: string; onClose(): void } | null;
  Overlay?(): View;
  useOverlayOpen?(): boolean;
}
