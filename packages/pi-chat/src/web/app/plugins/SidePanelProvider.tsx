import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { PluginUIContext } from "@manuelselch/pi-sdk/plugins";
import { ActionIcon, Tabs } from "@mantine/core";
import { IconArrowsMaximize, IconArrowsMinimize, IconLayoutSidebarRight } from "@tabler/icons-react";
import { usePluginSessionId, usePluginSidePanels } from "./PluginProvider.js";
import { ToolbarRefreshAction } from "./ToolbarRefreshAction.js";

type Panel = ReturnType<typeof usePluginSidePanels>[number];
type PanelMode = "closed" | "split" | "expanded";
type Selection = { mode: PanelMode; active: string | null; keepChat?: boolean };
const initialSelection: Selection = { mode: "closed", active: null };
const PanelState = createContext<{opened:boolean; expanded:boolean; available:boolean; panels:readonly Panel[]; active:string | null; viewSessionId:string | null; keepChat:boolean; openBesideChat(id:string):boolean; select(id:string | null):void; openPanel(id:string):boolean; toggle():void; expand():void; restore():void}>({ opened: false, expanded:false, available: false, panels:[], active:null, viewSessionId:null, keepChat:false, openBesideChat(){ return false; }, select() {}, openPanel() { return false; }, toggle() {}, expand() {}, restore() {} });

export function SidePanelProvider({children,view}:{children:ReactNode; view:PluginUIContext["view"]}) {
  const panels = usePluginSidePanels({view});
  const sessionId = usePluginSessionId();
  const key = view === "home" ? null : sessionId;
  const [selections,setSelections] = useState(() => new Map<string | null, Selection>());
  const {mode,active,keepChat} = selections.get(key) ?? initialSelection;
  const updateSelection = useCallback((update: (selection: Selection) => Selection) => {
    setSelections(previous => {
      const current = previous.get(key) ?? initialSelection;
      const next = update(current);
      if (next.mode === current.mode && next.active === current.active && next.keepChat === current.keepChat) return previous;
      return new Map(previous).set(key, next);
    });
  }, [key]);
  const setMode = useCallback((value: PanelMode | ((mode: PanelMode) => PanelMode)) =>
    updateSelection(current => ({ ...current, mode: typeof value === "function" ? value(current.mode) : value })), [updateSelection]);
  const setActive = useCallback((value: string | null) =>
    updateSelection(current => ({ ...current, active: value })), [updateSelection]);
  useEffect(()=>{
    if (!panels.length) setMode("closed");
    if (active && !panels.some(panel=>panel.id===active)) setActive(panels[0]?.id ?? null);
  },[panels,active,setActive,setMode]);
  return <PanelState.Provider value={{opened:mode!=="closed" && panels.length>0,expanded:mode==="expanded" && panels.length>0,available:panels.length>0,panels,active,viewSessionId:key,keepChat:!!keepChat,select:setActive,
    openBesideChat:id=>{
      if (!key || !panels.some(panel=>panel.id===id)) return false;
      updateSelection(()=>({mode:"split",active:id,keepChat:true}));
      return true;
    },
    openPanel:id=>{
      if (!panels.some(panel=>panel.id===id)) return false;
      setActive(id);
      setMode(value=>value==="closed" ? "split" : value);
      return true;
    },
    toggle:()=>updateSelection(current=>({...current,mode:current.mode==="closed" ? "split" : "closed",keepChat:false})),
    expand:()=>updateSelection(current=>current.mode==="split" ? {...current,mode:"expanded",keepChat:false} : current),
    restore:()=>setMode(value=>value==="expanded" ? "split" : value)}}>{children}</PanelState.Provider>;
}
export const useSidePanel = () => useContext(PanelState);

export function SidePanelToggle() {
  const panel = useSidePanel();
  const resize = useRef<HTMLButtonElement>(null);
  const wasExpanded = useRef(false);
  useLayoutEffect(()=>{
    if (!panel.keepChat && (panel.expanded || wasExpanded.current)) resize.current?.focus();
    wasExpanded.current = panel.expanded;
  },[panel.expanded,panel.keepChat]);
  if (!panel.available) return null;
  return <div role="group" aria-label="Side panel layout" className="flex shrink-0 items-center gap-1 border-l border-(--mantine-color-default-border) pl-3">
    {panel.opened && <ActionIcon ref={resize} variant="subtle" color="gray" aria-label={panel.expanded ? "Restore split view" : "Expand side panel"} aria-controls="plugin-side-panel" onClick={panel.expanded ? panel.restore : panel.expand}>{panel.expanded ? <IconArrowsMinimize size={18}/> : <IconArrowsMaximize size={18}/>}</ActionIcon>}
    {!panel.expanded && <ActionIcon variant={panel.opened ? "light" : "subtle"} color="gray" aria-label="Toggle side panel" aria-expanded={panel.opened} aria-controls="plugin-side-panel" onClick={panel.toggle}><IconLayoutSidebarRight size={18}/></ActionIcon>}
  </div>;
}

function fitPanelTabs(list: HTMLDivElement) {
  // Measure the real labeled tabs, including plugin icons and the current font.
  list.removeAttribute("data-compact");
  list.toggleAttribute("data-compact", list.scrollWidth > list.clientWidth);
}

function SidePanelTabs({ panels }: { panels: readonly Panel[] }) {
  const listRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (listRef.current) fitPanelTabs(listRef.current);
  });

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const fit = () => fitPanelTabs(list);
    const observer = new ResizeObserver(fit);
    observer.observe(list);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, []);

  return <Tabs.List ref={listRef} aria-label="Panel views" className="group/panel-tabs min-w-0 flex-1 flex-nowrap! overflow-x-auto scrollbar-none">
    {panels.map(item => <Tabs.Tab
      key={item.id}
      value={item.id}
      aria-label={item.label}
      className="h-10 shrink-0 justify-center focus-visible:-outline-offset-2! group-data-[compact]/panel-tabs:w-10 group-data-[compact]/panel-tabs:p-0!"
      classNames={{ tabLabel: "flex items-center justify-center gap-2" }}
    >
      <span className="pointer-events-none flex shrink-0 items-center" aria-hidden="true"><item.Icon/></span>
      <span className="group-data-[compact]/panel-tabs:hidden">{item.label}</span>
    </Tabs.Tab>)}
  </Tabs.List>;
}

export function PluginSidePanel({stacked = false}:{stacked?:boolean}) {
  const panel = useSidePanel();
  const {panels} = panel;
  const {active,select} = panel;
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const renderToolbar = useCallback((actions: ReactNode) => target ? createPortal(actions, target) : null, [target]);
  const noToolbar = useCallback(() => null, []);
  const selected = panels.find(item => item.id === active) ?? panels[0];
  if (!panel.opened || !selected) return null;

  const single = panels.length === 1;
  const Header = selected.Header;
  const toolbar = <div ref={setTarget} role="group" aria-label={`${selected.label} toolbar`}
    className={single
      ? "flex h-[42px] shrink-0 items-center justify-end gap-0.5 border-b border-(--mantine-color-default-border) px-3 empty:hidden"
      : "flex shrink-0 items-center gap-0.5 empty:hidden"}>
    {Header && <Header key={selected.id} renderToolbar={noToolbar} RefreshAction={ToolbarRefreshAction}/>}
  </div>;
  return <aside id="plugin-side-panel" data-stacked={stacked} data-expanded={panel.expanded} data-single-tab={single} aria-label="Side panel" className="pi-side-panel border-l border-(--mantine-color-default-border) bg-(--pi-sidebar-bg)">
    {single ? <div className="flex min-h-0 flex-1 flex-col">
      {toolbar}
      <selected.Component key={selected.id} renderToolbar={renderToolbar} RefreshAction={ToolbarRefreshAction}/>
    </div> : <Tabs value={selected.id} onChange={select} style={{display:"flex",flexDirection:"column"}} className="min-h-0 flex-1">
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 px-3">
        <SidePanelTabs panels={panels} />
        {toolbar}
      </div>
      {panels.map(item=><Tabs.Panel key={item.id} value={item.id} keepMounted={false} style={{flex:1}} className="flex min-h-0 flex-col">
        <item.Component renderToolbar={item.id === selected.id ? renderToolbar : noToolbar} RefreshAction={ToolbarRefreshAction}/>
      </Tabs.Panel>)}
    </Tabs>}
  </aside>;
}
