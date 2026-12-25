import { useLayoutEffect, useRef, useState } from "react";
import { ActionIcon, Textarea, UnstyledButton } from "@mantine/core";
import { IconArrowsMaximize, IconArrowsMinimize, IconBrowser, IconFiles, IconFolder, IconGitCompare, IconLayoutSidebar, IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand, IconListTree, IconTerminal2, IconTextWrap, IconX } from "@tabler/icons-react";
import { Explorer, type Organization } from "./Explorer";
import { DocumentPane } from "./DocumentPane";
import { OtherPanel, type OtherView } from "./OtherPanel";
import { files, firstChange } from "./data";

type View = "files" | "changes" | OtherView | `file:${string}`;
const tabId = (view: View) => "tab-" + encodeURIComponent(view);
const changed = files.filter(file => file.status);

function treeToggleIcon(concept: string | null, open: boolean) {
  if (concept === "left-sidebar") return IconLayoutSidebar;
  if (concept === "sidebar-arrows") return open ? IconLayoutSidebarLeftCollapse : IconLayoutSidebarLeftExpand;
  if (concept === "folder") return IconFolder;
  return IconListTree;
}

export function Workspace({ splitInitially, clean, concept }: { splitInitially: boolean; clean: boolean; concept: string | null }) {
  const [split, setSplit] = useState(splitInitially);
  const [view, setView] = useState<View>(clean ? "changes" : "files");
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [selectedChange, setSelectedChange] = useState(firstChange);
  const [tabs, setTabs] = useState<string[]>([]);
  const [query, setQuery] = useState({ files:"", changes:"" });
  const [changesOrganization, setChangesOrganization] = useState<Organization>("folders");
  const [expanded, setExpanded] = useState(new Set(["folders/src", "folders/src/review", "folders/tests", "categories/Source", "categories/Source/src", "categories/Source/src/review", "categories/Tests", "categories/Tests/tests"]));
  const [dockOpen, setDockOpen] = useState(true);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [browserWidth, setBrowserWidth] = useState(0);
  const [treeWidth, setTreeWidth] = useState(236);
  const [dragging, setDragging] = useState(false);
  const [wrap, setWrap] = useState(false);
  const browser = useRef<HTMLDivElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const scroll = useRef({ files:0, changes:0 });
  const drag = useRef<{ x:number; width:number } | null>(null);

  const mode = view === "changes" ? "changes" : "files";
  const changes = mode === "changes";
  const otherView = view === "browser" || view === "terminal" ? view : null;
  const narrow = browserWidth === 0 ? splitInitially : browserWidth < 760;
  const treeVisible = !otherView && (narrow ? overlayOpen : dockOpen);
  const TreeToggleIcon = treeToggleIcon(concept, treeVisible);
  const entries = changes ? (clean ? [] : changed) : files.filter(file => file.status !== "D");
  const path = view.startsWith("file:") ? view.slice(5) : changes ? selectedChange : selectedFile;
  const file = entries.find(item => item.path === path);
  const maxWidth = Math.max(175, Math.floor(browserWidth * .4));
  const clamp = (width: number) => Math.min(maxWidth, Math.max(175, width));
  const actualWidth = browserWidth ? clamp(treeWidth) : treeWidth;

  useLayoutEffect(() => {
    const element = browser.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setBrowserWidth(entry!.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!narrow) setOverlayOpen(false);
    else if (overlayOpen) browser.current?.querySelector<HTMLInputElement>("#project-explorer input")?.focus();
  }, [narrow, overlayOpen]);
  useLayoutEffect(() => {
    if (treeVisible && navigation.current) navigation.current.scrollTop = scroll.current[mode];
  }, [mode, treeVisible]);

  function closeOverlay() {
    setOverlayOpen(false);
    toggle.current?.focus();
  }
  function selectView(next: View) {
    setOverlayOpen(false);
    setView(next);
  }
  function focusTab(next: View) {
    requestAnimationFrame(() => document.getElementById(tabId(next))?.focus());
  }
  function selectPath(next: string) {
    if (changes) setSelectedChange(next);
    else {
      setSelectedFile(next);
      setView("files");
      if (view.startsWith("file:") && !narrow) focusTab("files");
    }
    if (narrow) closeOverlay();
  }
  function openTab(path: string) {
    setTabs(current => current.includes(path) ? current : [...current, path]);
    selectView(`file:${path}`);
    focusTab(`file:${path}`);
  }
  function closeTab(path: string) {
    setTabs(current => current.filter(item => item !== path));
    if (view === `file:${path}`) {
      selectView("files");
      focusTab("files");
    } else focusTab(view);
  }

  return <main className="app-shell">
    <header className="app-bar">
      <strong>Pi Chat</strong><span className="project-label">pi-chat</span>
      <ActionIcon className="layout-action" variant="subtle" color="gray" aria-label={split ? "Expand side panel" : "Restore split view"} onClick={() => setSplit(!split)}>
        {split ? <IconArrowsMaximize size={17}/> : <IconArrowsMinimize size={17}/>}
      </ActionIcon>
    </header>
    <div className="workspace" data-split={split}>
      {split && <section className="chat" aria-label="Conversation">
        <div className="transcript"><div>Can you review the file explorer changes?</div><p>I updated the explorer and its navigation tests.</p></div>
        <div className="composer"><Textarea variant="unstyled" aria-label="Message Pi" placeholder="Message Pi…"/></div>
      </section>}
      <section className="viewer" aria-label="Side panel"
        onKeyDown={event => { if (narrow && overlayOpen && event.key === "Escape") { event.stopPropagation(); closeOverlay(); } }}>
        <header className="viewer-bar" data-element="Stable explorer toolbar">
          <div className="tree-slot" data-empty={!!otherView}>{!otherView && <ActionIcon ref={toggle} size={28} variant={treeVisible ? "light" : "subtle"} color={treeVisible ? "blue" : "gray"}
            aria-label={treeVisible ? "Hide file tree" : "Show file tree"} aria-expanded={treeVisible} aria-controls="project-explorer"
            onClick={() => narrow ? overlayOpen ? closeOverlay() : setOverlayOpen(true) : setDockOpen(!dockOpen)}>
              <TreeToggleIcon size={17}/>
          </ActionIcon>}</div>
          <div className="view-tabs" role="group" aria-label="Viewer tabs">
            <UnstyledButton id={tabId("changes")} className="view-tab" aria-pressed={view === "changes"} onClick={() => selectView("changes")}><IconGitCompare size={15}/>Changes</UnstyledButton>
            <UnstyledButton id={tabId("files")} className="view-tab" aria-pressed={view === "files"} onClick={() => selectView("files")}><IconFiles size={15}/>Files</UnstyledButton>
            <UnstyledButton id={tabId("browser")} className="view-tab" aria-pressed={view === "browser"} onClick={() => selectView("browser")}><IconBrowser size={15}/>Browser</UnstyledButton>
            <UnstyledButton id={tabId("terminal")} className="view-tab" aria-pressed={view === "terminal"} onClick={() => selectView("terminal")}><IconTerminal2 size={15}/>Terminal</UnstyledButton>
            {tabs.map(path => <div key={path} className="extra-tab" data-active={view === `file:${path}`}>
              <UnstyledButton id={tabId(`file:${path}`)} className="view-tab" aria-pressed={view === `file:${path}`} aria-label={path}
                onClick={() => selectView(`file:${path}`)}><span>{path.split("/").at(-1)}</span></UnstyledButton>
              <ActionIcon size={20} variant="subtle" color="gray" aria-label={`Close ${path}`} onClick={() => closeTab(path)}><IconX size={12}/></ActionIcon>
            </div>)}
          </div>
          <div className="end-slot">{!otherView && <ActionIcon size={28} variant={wrap ? "light" : "subtle"} color={wrap ? "blue" : "gray"} aria-label="Wrap lines" aria-pressed={wrap}
            onClick={() => setWrap(!wrap)}><IconTextWrap size={17}/></ActionIcon>}</div>
        </header>
        <div className="browser" data-narrow={narrow} data-dragging={dragging} ref={browser}>
          {narrow && overlayOpen && <button className="scrim" tabIndex={-1} aria-label="Close file tree" onClick={closeOverlay}/>}
          <div className="explorer-surface" style={{ width: narrow ? 260 : actualWidth }} hidden={!treeVisible}>
            <Explorer navigationRef={navigation} changes={changes} files={entries} selected={path}
              query={query[mode]} onQuery={value => setQuery(current => ({ ...current, [mode]:value }))}
              organization={changes ? changesOrganization : "folders"} onOrganization={setChangesOrganization} expanded={expanded}
              onScroll={top => { if (treeVisible) scroll.current[mode] = top; }}
              onToggle={key => setExpanded(current => {
                const next = new Set(current);
                if (next.has(key)) next.delete(key);
                else next.add(key);
                return next;
              })} onSelect={selectPath}/>
          </div>
          {!narrow && treeVisible && <div className="splitter" role="separator" aria-label="Resize file tree" aria-orientation="vertical"
            aria-controls="project-explorer" aria-valuemin={175} aria-valuemax={maxWidth} aria-valuenow={actualWidth} tabIndex={0}
            onPointerDown={event => {
              if (event.button !== 0) return;
              event.currentTarget.focus();
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x:event.clientX, width:actualWidth };
              setDragging(true);
            }}
            onPointerMove={event => { if (drag.current) setTreeWidth(clamp(drag.current.width + event.clientX - drag.current.x)); }}
            onLostPointerCapture={() => { drag.current = null; setDragging(false); }}
            onKeyDown={event => {
              const targets: Record<string, number> = { ArrowLeft:actualWidth - 8, ArrowRight:actualWidth + 8, Home:175, End:maxWidth };
              if (targets[event.key] === undefined) return;
              event.preventDefault();
              setTreeWidth(clamp(targets[event.key]!));
            }}/>}
          {otherView ? <OtherPanel view={otherView}/> : <DocumentPane file={file} changes={changes} count={entries.length} wrap={wrap}
            onOpenTab={view === "files" && file ? () => openTab(file.path) : undefined}/>}
        </div>
      </section>
    </div>
  </main>;
}
