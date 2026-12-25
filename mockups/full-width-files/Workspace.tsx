import { useEffect, useRef, useState } from "react";
import { ActionIcon, Group, Textarea } from "@mantine/core";
import { IconArrowsMaximize, IconArrowsMinimize, IconListTree, IconRefresh } from "@tabler/icons-react";
import { TabStrip, tabId, type Tab } from "../files-tab-strip/TabStrip";
import { PluginViews } from "../files-tab-strip/PluginViews";
import { pluginViews, type PluginView } from "../files-tab-strip/plugin-views";
import { files } from "../files-tab-strip/demo";
import { initialExpansion, ProjectTree, type Organization } from "./ProjectTree";

const pinned: Tab[] = [{ key: "changes", panel: "changes", label: "Changes" }, { key: "files", panel: "files", label: "Files" }];
const fileKey = (path: string) => `file:${path}`;

function FileContent({ path }: { path: string }) {
  const slash = path.lastIndexOf("/");
  return <section className="file-content" aria-label="File viewer">
    <div className="file-heading" data-element="Compact file header">
      <span className="file-name">{path.slice(slash + 1)}</span>
      {slash >= 0 && <span className="file-parent">{path.slice(0, slash)}</span>}
    </div>
    <div className="source" data-wrap="true">
      {files[path]?.trimEnd().split("\n").map((line, index) => <div key={index} className="code-row">
        <span className="line-number">{index + 1}</span><code>{line || " "}</code>
      </div>)}
    </div>
  </section>;
}

export function Workspace({ splitInitially }: { splitInitially: boolean }) {
  const [split, setSplit] = useState(splitInitially);
  const [active, setActive] = useState("files");
  const [preview, setPreview] = useState<string | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const [plugins, setPlugins] = useState<PluginView[]>([]);
  const [terminal, setTerminal] = useState("");
  const [expanded, setExpanded] = useState(new Set(initialExpansion));
  const [organization, setOrganization] = useState<Organization>("folders");
  const [narrow, setNarrow] = useState(splitInitially);
  const [docked, setDocked] = useState(true);
  const [overlay, setOverlay] = useState(false);
  const [refresh, setRefresh] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const browser = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setNarrow(entry!.contentRect.width < 760));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!narrow) setOverlay(false);
    else if (overlay) browser.current?.querySelector<HTMLButtonElement>("nav button")?.focus();
  }, [narrow, overlay]);
  useEffect(() => {
    if (!refresh) return;
    const timer = window.setTimeout(() => setRefresh(false), 350);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const tabs: Tab[] = [...pinned, ...kept.map(path => ({ key:fileKey(path), panel:"files" as const, label:path, path })),
    ...(preview ? [{ key:fileKey(preview), panel:"files" as const, label:preview, path:preview, preview:true }] : []),
    ...plugins.map(id => ({ key:id, panel:id, label:pluginViews.find(view => view.id === id)!.label }))];
  const path = tabs.find(tab => tab.key === active)?.path;
  const root = active === "files";
  const activePlugin = plugins.find(id => id === active);
  const treeShown = root || (narrow ? overlay : docked);

  function select(key: string) {
    setOverlay(false);
    setActive(key);
  }

  function focusTab(key: string) { requestAnimationFrame(() => document.getElementById(tabId(key))?.focus()); }

  function open(path: string) {
    if (!kept.includes(path)) setPreview(path);
    select(fileKey(path));
    focusTab(fileKey(path));
  }

  function close(key: string) {
    const tab = tabs.find(item => item.key === key);
    if (tab?.path === preview) setPreview(null);
    else if (tab?.path) setKept(items => items.filter(path => path !== tab.path));
    else setPlugins(items => items.filter(id => id !== key));
    if (active !== key) { focusTab(active); return; }
    const next = tabs[tabs.findIndex(item => item.key === key) - 1]?.key ?? "files";
    select(next);
    focusTab(next);
  }

  function closeOverlay() {
    setOverlay(false);
    toggle.current?.focus();
  }

  return <main className="shell full-files-shell">
    <header>
      <Group gap="xs"><strong>Pi Chat</strong><span className="project-label">pi-chat</span></Group>
      <ActionIcon variant="subtle" color="gray" aria-label={split ? "Expand side panel" : "Restore split view"} onClick={() => setSplit(!split)}>
        {split ? <IconArrowsMaximize size={17}/> : <IconArrowsMinimize size={17}/>}
      </ActionIcon>
    </header>
    <div className="workspace" data-panel="true" data-expanded={!split}>
      <section className="chat" aria-label="Conversation">
        <div className="transcript"><p className="user-message">Can you review the file viewer changes?</p><p className="assistant-message">The source is under <code>src/review</code>.</p></div>
        <div className="composer"><Textarea variant="unstyled" aria-label="Message Pi" placeholder="Message Pi…"/></div>
      </section>
      <aside className="viewer" ref={panel} aria-label="Side panel"
        onKeyDown={event => { if (overlay && event.key === "Escape") closeOverlay(); }}>
        <div className="full-files-tab-row">
          {path && <div className="full-files-tree-action">
            <ActionIcon ref={toggle} size={28} variant="subtle" color="gray" aria-label={treeShown ? "Hide file tree" : "Show file tree"}
              aria-expanded={treeShown} aria-controls="project-browser" onClick={() => {
                if (!narrow) setDocked(!docked);
                else if (overlay) closeOverlay();
                else setOverlay(true);
              }}><IconListTree size={17}/></ActionIcon>
          </div>}
          <TabStrip tabs={tabs} active={active} onSelect={select} onClose={close}
            onKeep={path => { setKept(items => [...items,path]); setPreview(null); focusTab(fileKey(path)); }}
            onOpenPlugin={id => { setPlugins(items => items.includes(id) ? items : [...items,id]); select(id); focusTab(id); }}
            actions={!activePlugin && <ActionIcon size={28} variant="subtle" color="gray" aria-label={active === "changes" ? "Refresh changes" : "Refresh files"}
              loading={refresh} onClick={() => setRefresh(true)}><IconRefresh size={16}/></ActionIcon>}/>
        </div>
        <div className="panel-body">
          {(root || path) && <section id="view-files" className="files-view" role="tabpanel" aria-labelledby={tabId(active)}>
            <div className="full-files-browser" data-root={root} data-narrow={narrow} data-tree={treeShown} data-element={root ? "Files tab, full panel tree" : "Open file tab"}>
              {narrow && overlay && !root && <button className="full-files-scrim" tabIndex={-1} aria-label="Close file tree" onClick={closeOverlay}/>}
              <div id="project-browser" ref={browser} className="full-files-tree-surface" hidden={!treeShown}>
                <ProjectTree organization={organization} onOrganization={setOrganization} expanded={expanded} active={path} onOpen={open}
                  onToggle={key => setExpanded(current => {
                    const next = new Set(current);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  })}/>
              </div>
              {path && <FileContent path={path}/>}
            </div>
          </section>}
          {active === "changes" && <section id="view-changes" className="changes-view" role="tabpanel" aria-labelledby={tabId(active)}>
            <div className="file-heading"><span className="file-name">Working tree</span></div>
            <div className="changes-content"><pre className="diff-sample">+ return waitForConfirmedMessage(client, sessionId, message);</pre></div>
          </section>}
          <PluginViews active={activePlugin} input={terminal} onInput={setTerminal}/>
        </div>
      </aside>
    </div>
  </main>;
}
