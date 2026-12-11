import { selectKeyboard } from "../stores/chat-selectors.js";
import { useLayoutEffect, useRef } from "react";
import { useAppController } from "../AppControllerContext.js";
import { useOverlays } from "../overlays/OverlayController.js";
import { useSidePanel } from "../plugins/SidePanelProvider.js";
import { escapeIntent } from "./shortcuts.js";
import { focusComposer } from "../../hooks/composer-focus.js";

export function GlobalKeyboardController() {
  const chat = useAppController(selectKeyboard);
  const overlays = useOverlays();
  const panel = useSidePanel();
  const state = useRef({ overlayOpen: false, menuOpen: false, promptPending: false, busy: false, abort: chat.abort, sidebarOpen: false, desktop: false, toggleProjects: () => {}, closeProjects: () => {}, panelExpanded: false, restorePanel: panel.restore });
  state.current = {
    overlayOpen: overlays.anyOpen || (chat.state.prompts.length > 0 && !chat.minimized),
    promptPending: chat.state.prompts.length > 0,
    menuOpen: false,
    busy: chat.state.status === "running" || chat.state.status === "aborting",
    abort: chat.abort,
    sidebarOpen: overlays.state.projects && overlays.projectsPresentation === "sidebar",
    desktop: overlays.projectsPresentation === "sidebar",
    toggleProjects: () => { overlays.toggle("projects"); focusComposer(); },
    closeProjects: () => overlays.close("projects"),
    panelExpanded: panel.expanded,
    restorePanel: panel.restore,
  };

  useLayoutEffect(() => {
    const ownedEscape = new WeakSet<globalThis.KeyboardEvent>();
    function onKeyDown(event: globalThis.KeyboardEvent): void {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      if (event.target instanceof Element && event.target.closest("[data-keyboard-owner]")) return;
      const current = state.current;
      const overlayOpen = current.overlayOpen || document.querySelector("[role='dialog']") !== null;
      if (!overlayOpen && current.sidebarOpen && event.target instanceof Element && event.target.closest("[data-projects-sidebar]")) {
        event.preventDefault();
        event.stopPropagation();
        current.closeProjects();
        return;
      }
      // Expanded workspace owns Escape after editors/overlays have handled it.
      if (current.panelExpanded) {
        // Remember ownership before a popup's Escape handler hides its DOM.
        const popupOpen = Array.from(document.querySelectorAll("[role='dialog'], [role='menu'], [role='listbox'], [data-command-menu]"))
          .some(element=>element.getClientRects().length>0 && getComputedStyle(element).visibility!=="hidden");
        if (current.overlayOpen || current.promptPending || popupOpen) ownedEscape.add(event);
        return;
      }
      const menuOpen = document.querySelector("[data-command-menu]") !== null;
      if (escapeIntent({ ...current, overlayOpen, menuOpen }) === "abort" && !current.promptPending) current.abort();
    }
    function restorePanel(event: globalThis.KeyboardEvent): void {
      const current = state.current;
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || !current.panelExpanded || ownedEscape.has(event)) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [data-projects-sidebar], [data-keyboard-owner]")) return;
      event.preventDefault();
      current.restorePanel();
    }
    function toggleSidebar(event: globalThis.KeyboardEvent): void {
      if (event.key.toLowerCase() !== "b" || !(event.metaKey || event.ctrlKey) || (event.metaKey && event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      const current = state.current;
      if (!current.desktop || current.overlayOpen || current.promptPending || document.querySelector("[role='dialog']")) return;
      event.preventDefault();
      current.toggleProjects();
    }
    window.addEventListener("keydown", toggleSidebar);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keydown", restorePanel);
    return () => {
      window.removeEventListener("keydown", toggleSidebar);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keydown", restorePanel);
    };
  }, []);

  return null;
}
