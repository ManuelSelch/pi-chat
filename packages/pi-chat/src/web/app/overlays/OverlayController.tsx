import { createContext, useCallback, useContext, useMemo, useReducer, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useMediaQuery } from "@mantine/hooks";
import { useWorkspaceNavigation } from "./WorkspaceNavigationContext.js";
import { usePluginCommandRefreshers, usePluginOverlayOpen } from "../plugins/PluginProvider.js";

export type OverlayName = "projects" | "quickOpen";

export interface OverlayState {
  projects: boolean;
  settings: boolean;
  quickOpen: boolean;
}

type SettingsOrigin = "quickOpen" | "home";
interface NavigationState extends OverlayState {
  settingsOrigin: SettingsOrigin | null;
  resumeQuickOpen: boolean;
  quickOpenQuery: string;
  quickOpenRequest: number;
}
interface OverlayAction {
  type: "open" | "close" | "toggle" | "closeAll" | "openSettings" | "leaveSettings" | "openQuickSwitcher" | "resumeQuickSwitcher";
  restoreSearch?: boolean;
  query?: string;
  name?: OverlayName;
  origin?: SettingsOrigin;
}

const initialState: NavigationState = {
  projects: false,
  settings: false,
  quickOpen: false,
  settingsOrigin: null,
  resumeQuickOpen: false,
  quickOpenQuery: "",
  quickOpenRequest: 0,
};

function reduce(state: NavigationState, action: OverlayAction): NavigationState {
  if (state.settings && (action.type === "openQuickSwitcher" || action.type === "resumeQuickSwitcher" || action.name === "quickOpen")) return state;
  if (action.type === "openQuickSwitcher")
    return { ...state, quickOpen: true, settings: false, settingsOrigin: null, resumeQuickOpen: false, quickOpenQuery: action.query ?? "", quickOpenRequest: state.quickOpenRequest + 1 };
  if (action.type === "resumeQuickSwitcher")
    return { ...state, quickOpen: true, settings: false, resumeQuickOpen: true };
  if (action.type === "closeAll") return initialState;
  if (action.type === "openSettings")
    return { ...state, settings: true, quickOpen: false, settingsOrigin: action.origin ?? null, resumeQuickOpen: false };
  if (action.type === "leaveSettings") {
    if (!state.settings) return state;
    const resume = !!action.restoreSearch && state.settingsOrigin === "quickOpen";
    return { ...state, settings: false, quickOpen: resume, resumeQuickOpen: resume, settingsOrigin: null };
  }
  if (!action.name) return state;
  const opened = action.type === "open" || (action.type === "toggle" && !state[action.name]);
  if (action.name === "quickOpen")
    return { ...state, quickOpen: opened, resumeQuickOpen: false, quickOpenQuery: opened ? "" : state.quickOpenQuery, quickOpenRequest: opened ? state.quickOpenRequest + 1 : state.quickOpenRequest };
  return { ...state, [action.name]: opened };
}

interface OverlayControllerValue {
  state: OverlayState;
  settingsOrigin: SettingsOrigin | null;
  resumeQuickOpen: boolean;
  quickOpenQuery: string;
  quickOpenRequest: number;
  openQuickSwitcher(query?: string): void;
  resumeQuickSwitcher(): void;
  openSettings(origin?: SettingsOrigin): void;
  backFromSettings(): void;
  dismissSettings(): void;
  /** Blocking overlays only; desktop project navigation does not own focus. */
  anyOpen: boolean;
  projectsPresentation: "sidebar" | "drawer";
  open(name: OverlayName): void;
  close(name: OverlayName): void;
  toggle(name: OverlayName): void;
  closeAll(): void;
}

const OverlayContext = createContext<OverlayControllerValue | undefined>(undefined);

export function OverlayController({ children }: { children: ReactNode }) {
  const blocking = usePluginOverlayOpen();
  const navigation = useWorkspaceNavigation();
  const [state, dispatch] = useReducer(reduce, initialState, state => ({ ...state, settings: atSettingsRoute() }));
  const leaving = useRef<"back" | "dismiss" | null>(null);

  const enterSettings = useCallback((origin?: SettingsOrigin) => {
    if (atSettingsRoute()) return;
    window.history.pushState({ piChatSettingsEntry: true }, "", withPath("/settings"));
    dispatch({ type: "openSettings", origin });
  }, []);
  const leaveSettings = useCallback((mode: "back" | "dismiss") => {
    if (!atSettingsRoute() || leaving.current) return;
    if (window.history.state?.piChatSettingsEntry === true) {
      leaving.current = mode;
      window.history.back();
      return;
    }
    window.history.replaceState(window.history.state, "", withPath("/"));
    dispatch({ type: "leaveSettings", restoreSearch: mode === "back" });
  }, []);
  useLayoutEffect(() => {
    const pop = () => {
      const mode = leaving.current;
      leaving.current = null;
      if (atSettingsRoute()) dispatch({ type: "openSettings" });
      else dispatch({ type: "leaveSettings", restoreSearch: mode !== "dismiss" });
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const commands = usePluginCommandRefreshers();
  const refreshers = useRef(commands);
  refreshers.current = commands;
  useLayoutEffect(() => {
    if (state.quickOpen) refreshers.current.forEach(refresh => refresh());
  }, [state.quickOpen, state.quickOpenRequest]);
  useLayoutEffect(() => navigation.subscribe(() => {
    const request = navigation.read();
    if (request) dispatch({ type: "openQuickSwitcher", query: request.query });
  }), [navigation]);
  useEffect(() => {
    if (!window.__piChatDesktop) return;
    const openFromMenu = () => enterSettings();
    window.addEventListener("pi-chat:open-settings", openFromMenu);
    return () => window.removeEventListener("pi-chat:open-settings", openFromMenu);
  }, [enterSettings]);

  const desktop = useMediaQuery("(min-width: 640px)", undefined, { getInitialValueInEffect: false });
  const value = useMemo<OverlayControllerValue>(() => ({
    state: { projects: state.projects, settings: state.settings, quickOpen: state.quickOpen },
    settingsOrigin: state.settingsOrigin,
    resumeQuickOpen: state.resumeQuickOpen,
    quickOpenQuery: state.quickOpenQuery,
    quickOpenRequest: state.quickOpenRequest,
    openQuickSwitcher: query => dispatch({ type: "openQuickSwitcher", query }),
    resumeQuickSwitcher: () => dispatch({ type: "resumeQuickSwitcher" }),
    openSettings: enterSettings,
    backFromSettings: () => leaveSettings("back"),
    dismissSettings: () => leaveSettings("dismiss"),
    projectsPresentation: desktop ? "sidebar" : "drawer",
    anyOpen: (!desktop && state.projects) || blocking || state.settings || state.quickOpen,
    open: name => dispatch({ type: "open", name }),
    close: name => dispatch({ type: "close", name }),
    toggle: name => dispatch({ type: "toggle", name }),
    closeAll: () => { leaveSettings("dismiss"); dispatch({ type: "closeAll" }); },
  }), [state, desktop, blocking, enterSettings, leaveSettings]);

  return <OverlayContext.Provider value={value}>{children}</OverlayContext.Provider>;
}

function atSettingsRoute() { return window.location.pathname === "/settings"; }
function withPath(path: string) { return `${path}${window.location.search}${window.location.hash}`; }

export function useOverlays(): OverlayControllerValue {
  const value = useContext(OverlayContext);
  if (!value) throw new Error("useOverlays must be used inside OverlayController");
  return value;
}
