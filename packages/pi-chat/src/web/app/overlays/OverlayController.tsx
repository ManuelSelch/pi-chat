import { createContext, useContext, useMemo, useReducer, useLayoutEffect, useRef, type ReactNode } from "react";
import { useMediaQuery } from "@mantine/hooks";
import { useWorkspaceNavigation } from "./WorkspaceNavigationContext.js";
import { usePluginCommandRefreshers, usePluginOverlayOpen } from "../plugins/PluginProvider.js";

export type OverlayName = "projects" | "settings" | "quickOpen";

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
  type: "open" | "close" | "toggle" | "closeAll" | "openSettings" | "back" | "openQuickSwitcher" | "resumeQuickSwitcher";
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
  if (action.type === "openQuickSwitcher")
    return { ...state, quickOpen: true, settings: false, settingsOrigin: null, resumeQuickOpen: false, quickOpenQuery: action.query ?? "", quickOpenRequest: state.quickOpenRequest + 1 };
  if (action.type === "resumeQuickSwitcher")
    return { ...state, quickOpen: true, settings: false, resumeQuickOpen: true };
  if (action.type === "closeAll") return initialState;
  if (action.type === "openSettings")
    return { ...state, settings: true, quickOpen: false, settingsOrigin: action.origin ?? null, resumeQuickOpen: false };
  if (action.type === "back")
    return { ...state, settings: false, quickOpen: state.settingsOrigin === "quickOpen", resumeQuickOpen: state.settingsOrigin === "quickOpen", settingsOrigin: null };
  if (!action.name) return state;
  const opened = action.type === "open" || (action.type === "toggle" && !state[action.name]);
  if (action.name === "settings")
    return { ...state, settings: opened, quickOpen: opened ? false : state.quickOpen, settingsOrigin: null };
  if (action.name === "quickOpen")
    return { ...state, quickOpen: opened, settings: opened ? false : state.settings, resumeQuickOpen: false, settingsOrigin: opened ? null : state.settingsOrigin, quickOpenQuery: opened ? "" : state.quickOpenQuery, quickOpenRequest: opened ? state.quickOpenRequest + 1 : state.quickOpenRequest };
  return { ...state, [action.name]: opened };
}

interface OverlayControllerValue {
  state: OverlayState;
  settingsOrigin: SettingsOrigin | null;
  resumeQuickOpen: boolean;
  quickOpenQuery: string;
  quickOpenRequest: number;
  resumeQuickSwitcher(): void;
  openSettings(origin: SettingsOrigin): void;
  backFromSettings(): void;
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
  const [state, dispatch] = useReducer(reduce, initialState);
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
  const desktop = useMediaQuery("(min-width: 640px)", undefined, { getInitialValueInEffect: false });
  const value = useMemo<OverlayControllerValue>(() => ({
    state: { projects: state.projects, settings: state.settings, quickOpen: state.quickOpen },
    settingsOrigin: state.settingsOrigin,
    resumeQuickOpen: state.resumeQuickOpen,
    quickOpenQuery: state.quickOpenQuery,
    quickOpenRequest: state.quickOpenRequest,
    resumeQuickSwitcher: () => dispatch({ type: "resumeQuickSwitcher" }),
    openSettings: origin => dispatch({ type: "openSettings", origin }),
    backFromSettings: () => dispatch({ type: "back" }),
    projectsPresentation: desktop ? "sidebar" : "drawer",
    anyOpen: (!desktop && state.projects) || blocking || state.settings || state.quickOpen,
    open: (name) => dispatch({ type: "open", name }),
    close: (name) => dispatch({ type: "close", name }),
    toggle: (name) => dispatch({ type: "toggle", name }),
    closeAll: () => dispatch({ type: "closeAll" }),
  }), [state, desktop, blocking]);

  return <OverlayContext.Provider value={value}>{children}</OverlayContext.Provider>;
}

export function useOverlays(): OverlayControllerValue {
  const value = useContext(OverlayContext);
  if (!value) throw new Error("useOverlays must be used inside OverlayController");
  return value;
}
