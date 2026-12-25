import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { PluginUIContext } from "@manuelselch/pi-sdk/plugins";
import { ActionIcon } from "@mantine/core";
import { IconArrowsMaximize, IconArrowsMinimize, IconFile, IconLayoutSidebarRight } from "@tabler/icons-react";
import { usePluginSessionId, usePluginSidePanels } from "./PluginProvider.js";
import { ToolbarRefreshAction } from "./ToolbarRefreshAction.js";
import { SidePanelTabs, panelTabId } from "./SidePanelTabs.js";

type Panel = ReturnType<typeof usePluginSidePanels>[number];
type PanelMode = "closed" | "split" | "expanded";
type Selection = { mode: PanelMode; active: string | null; openedIds?: readonly string[]; keepChat?: boolean };
const initialSelection: Selection = { mode: "closed", active: null };
function activate(selection: Selection, id: string | null, panels: readonly Panel[]): Selection {
  const ids = selection.openedIds ?? [];
  return { ...selection, active:id, openedIds:id && !ids.includes(id) && panels.some(panel=>panel.id===id && (!panel.pinned || panel.keepMounted) && !panel.tabOnly) ? [...ids,id] : ids };
}
const PanelState = createContext<{opened:boolean; expanded:boolean; available:boolean; panels:readonly Panel[]; openedIds:readonly string[]; active:string | null; viewSessionId:string | null; keepChat:boolean; openBesideChat(id:string):boolean; select(id:string | null):void; closeTab(id:string):void; openPanel(id:string):boolean; toggle():void; expand():void; restore():void}>({ opened: false, expanded:false, available: false, panels:[], openedIds:[], active:null, viewSessionId:null, keepChat:false, openBesideChat(){ return false; }, select() {}, closeTab() {}, openPanel() { return false; }, toggle() {}, expand() {}, restore() {} });

export function SidePanelProvider({children,view}:{children:ReactNode; view:PluginUIContext["view"]}) {
  const panels = usePluginSidePanels({view});
  const sessionId = usePluginSessionId();
  const key = view === "home" ? null : sessionId;
  const [selections,setSelections] = useState(() => new Map<string | null, Selection>());
  const {mode,active,openedIds,keepChat} = selections.get(key) ?? initialSelection;
  const fallback = (panels.find(panel=>panel.pinned && !panel.tabOnly) ?? panels.find(panel=>!panel.tabOnly) ?? panels[0])?.id ?? null;
  const revealed = useRef(new Map<string, string>());
  const previousTabs = useRef<{ key: typeof key; populated: Set<string> } | null>(null);
  const updateSelection = useCallback((update: (selection: Selection) => Selection) => {
    setSelections(previous => {
      const current = previous.get(key) ?? initialSelection;
      const next = update(current);
      if (next.mode === current.mode && next.active === current.active && next.openedIds === current.openedIds && next.keepChat === current.keepChat) return previous;
      return new Map(previous).set(key, next);
    });
  }, [key]);
  const setMode = useCallback((value: PanelMode | ((mode: PanelMode) => PanelMode)) =>
    updateSelection(current => ({ ...current, mode: typeof value === "function" ? value(current.mode) : value })), [updateSelection]);
  useEffect(()=>{
    const availableIds = new Set(panels.map(panel=>panel.id));
    if (active && !availableIds.has(active) || openedIds?.some(id=>!availableIds.has(id)) || mode!=="closed" && !panels.length)
      updateSelection(current=>{
        const retained = current.openedIds?.filter(id=>availableIds.has(id));
        const next = {...current, openedIds:retained, mode:panels.length ? current.mode : "closed" as const};
        return current.active && !availableIds.has(current.active) ? activate(next,fallback,panels) : next;
      });
  },[panels,active,openedIds,mode,fallback,updateSelection]);
  useEffect(() => {
    const previous = previousTabs.current;
    previousTabs.current = { key, populated: new Set(panels.filter(panel => panel.tabOnly && panel.tabs?.tabs.length).map(panel => panel.id)) };
    const selected = panels.find(panel => panel.id === active);
    if (!selected?.tabOnly || previous?.key !== key || !previous.populated.has(selected.id) || selected.tabs?.tabs.length !== 0) return;
    updateSelection(current => current.active === selected.id
      ? { ...activate(current, fallback === selected.id ? null : fallback, panels), mode: "closed", keepChat: false }
      : current);
  }, [active, fallback, key, panels, updateSelection]);
  useEffect(() => {
    if (!key) return;
    for (const panel of panels) {
      const request = panel.tabs?.reveal;
      if (!request || !panel.tabs?.tabs.some(tab => tab.id === request.id)) continue;
      const scope = childKey(key, panel.id);
      if (revealed.current.get(scope) === request.token) continue;
      revealed.current.set(scope, request.token);
      panel.tabs.select(request.id);
      updateSelection(current => ({ ...activate(current, panel.id, panels), mode: current.mode === "closed" ? "split" : current.mode }));
    }
  }, [key, panels, updateSelection]);
  return <PanelState.Provider value={{opened:mode!=="closed" && panels.length>0,expanded:mode==="expanded" && panels.length>0,available:panels.length>0,panels,openedIds:openedIds ?? [],active,viewSessionId:key,keepChat:!!keepChat,
    select:id=>updateSelection(current=>activate(current,id,panels)),
    closeTab:id=>updateSelection(current=>{
      const ids=current.openedIds ?? [];
      if (!ids.includes(id)) return current;
      const remaining=ids.filter(item=>item!==id);
      const next=ids[ids.indexOf(id)-1] ?? panels.filter(panel=>panel.pinned).at(-1)?.id ?? remaining[0] ?? null;
      return {...current,openedIds:remaining,active:current.active===id ? next : current.active};
    }),
    openBesideChat:id=>{
      if (!key || !panels.some(panel=>panel.id===id)) return false;
      updateSelection(current=>({...activate(current,id,panels),mode:"split",keepChat:true}));
      return true;
    },
    openPanel:id=>{
      if (!panels.some(panel=>panel.id===id)) return false;
      updateSelection(current=>({...activate(current,id,panels),mode:current.mode==="closed" ? "split" : current.mode}));
      return true;
    },
    toggle:()=>updateSelection(current=>{
      const next=current.openedIds===undefined ? activate(current,current.active ?? fallback,panels) : current;
      return {...next,mode:current.mode==="closed" ? "split" : "closed",keepChat:false};
    }),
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

const childKey = (panelId: string, tabId: string) => JSON.stringify([panelId,tabId]);

export function PluginSidePanel({stacked = false}:{stacked?:boolean}) {
  const panel = useSidePanel();
  const {panels,active,select,openedIds,closeTab} = panel;
  const id = useId();
  const [startTarget, setStartTarget] = useState<HTMLDivElement | null>(null);
  const [endTarget, setEndTarget] = useState<HTMLDivElement | null>(null);
  const renderToolbar = useCallback((actions: ReactNode, placement: "start" | "end" = "end") => {
    const target = placement === "start" ? startTarget : endTarget;
    return target ? createPortal(actions, target) : null;
  }, [startTarget, endTarget]);
  const noToolbar = useCallback(() => null, []);
  const selected = panels.find(item => item.id === active) ?? (panels.length===1 ? panels[0] : undefined);
  const kept = panels.filter(item => item.keepMounted && (item.pinned
    ? panel.opened && (item.id === active || openedIds.includes(item.id))
    : item.tabs?.tabs.length || item.id === active));
  if (!panel.opened && !kept.length) return null;

  const single = panels.length === 1 && !selected?.useTabs && !selected?.tabOnly;
  const Header = selected?.Header;
  const childId = selected?.tabs?.activeId;
  const activeKey = selected ? childId != null ? childKey(selected.id,childId) : selected.tabOnly ? null : selected.id : null;
  const fixed = panels.filter(item => item.pinned && !item.tabOnly);
  const availableById = new Map(panels.map(item => [item.id,item]));
  const opened = openedIds.flatMap(id => {
    const item = availableById.get(id);
    return item && !item.pinned && !item.tabOnly ? [item] : [];
  });
  const visible = [...fixed,...opened,...panels.filter(item => item.tabOnly)];
  const rootTab = (item: Panel) => ({
    key: item.id, label: item.label, icon: <item.Icon/>,
    select: () => { item.tabs?.select(null); select(item.id); },
    close: item.pinned ? undefined : () => closeTab(item.id),
  });
  const tabs = [
    ...fixed.map(rootTab),
    ...visible.flatMap(item => item.tabs?.tabs.map(tab => ({
      ...tab,key:childKey(item.id,tab.id),icon:item.tabOnly ? <item.Icon/> : <IconFile size={15}/>,
      select:()=>{item.tabs?.select(tab.id);select(item.id);},
      close:item.tabs?.close ? ()=>item.tabs?.close?.(tab.id) : undefined,
      keep:tab.preview && item.tabs?.keep ? ()=>item.tabs?.keep?.(tab.id) : undefined,
    })) ?? []),
    ...opened.map(rootTab),
  ];
  const launcher = [
    ...panels.flatMap(item => item.tabs?.launchers?.map(entry => ({
      key:childKey(item.id,entry.id),label:entry.label,icon:<item.Icon/>,open:false,
      select:()=>{ if (entry.run() !== false) select(item.id); },
    })) ?? []),
    ...panels.filter(item=>!item.pinned && !item.tabOnly).map(item=>({
      key:item.id,label:item.label,icon:<item.Icon/>,open:openedIds.includes(item.id),select:()=>select(item.id),
    })),
  ];
  const leading = panel.opened && selected && <div ref={setStartTarget} role="group" aria-label={`${selected.label} navigation controls`}
    className="flex shrink-0 items-center gap-0.5 border-r border-(--mantine-color-default-border) px-1 empty:hidden"/>;
  const toolbar = panel.opened && selected && <div ref={setEndTarget} role="group" aria-label={`${selected.label} toolbar`}
    className={`flex shrink-0 items-center gap-0.5 px-1 empty:hidden${single ? " ml-auto pr-3" : ""}`}>
    {Header && <Header key={selected?.id} active renderToolbar={noToolbar} RefreshAction={ToolbarRefreshAction}/>}
  </div>;
  const content = panels.filter(item => kept.includes(item) || panel.opened && item.id === selected?.id);
  return <aside id="plugin-side-panel" hidden={!panel.opened} data-stacked={stacked} data-expanded={panel.expanded} data-single-tab={single} aria-label="Side panel"
    className="pi-side-panel border-l border-(--mantine-color-default-border) bg-(--pi-sidebar-bg) [&[hidden]]:!hidden">
    {panel.opened && (single
      ? <div className="hidden h-[42px] shrink-0 border-b border-(--mantine-color-default-border) has-[>div:not(:empty)]:flex">{leading}{toolbar}</div>
      : <SidePanelTabs id={id} tabs={tabs} active={activeKey} launcher={launcher} leading={leading}>{toolbar}</SidePanelTabs>)}
    {content.length > 0 && <div id={`${id}-content`} role={!single && activeKey ? "tabpanel" : undefined} aria-labelledby={!single && activeKey ? panelTabId(id,activeKey) : undefined}
      className="flex min-h-0 flex-1 flex-col">
      {content.map(item => {
        const visible = panel.opened && item.id === selected?.id;
        return <div key={item.id} hidden={!visible} className="flex min-h-0 flex-1 flex-col [&[hidden]]:hidden">
          <item.Component active={visible} renderToolbar={visible ? renderToolbar : noToolbar} RefreshAction={ToolbarRefreshAction}/>
        </div>;
      })}
    </div>}
  </aside>;
}
