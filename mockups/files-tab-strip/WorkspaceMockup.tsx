import { useState } from "react";
import { ActionIcon, Anchor, Button, Group, Text, Textarea, UnstyledButton } from "@mantine/core";
import { IconArrowsMaximize, IconArrowsMinimize, IconCode, IconLayoutSidebarRight, IconListTree, IconRefresh } from "@tabler/icons-react";
import { FileTree } from "../file-viewer-polish/FileTree";
import { clientPath, crowdedPaths, linkedLine, linkedPath, paths } from "./demo";
import { SourcePane, type LineTarget, type ReviewDraft } from "./SourcePane";
import { TabStrip, tabId, type Tab } from "./TabStrip";
import { pluginViews, type PluginView } from "./plugin-views";
import { PluginViews } from "./PluginViews";

const panels: Tab[] = [{ key: "changes", panel: "changes", label: "Changes" }, { key: "files", panel: "files", label: "Files" }];
const fileKey = (path: string) => `file:${path}`;

export function WorkspaceMockup({ state }: { state: string | null }) {
  const hasPreview = state !== "empty";
  const [active, setActive] = useState(hasPreview ? fileKey(linkedPath) : "files");
  const [preview, setPreview] = useState<string | null>(hasPreview ? linkedPath : null);
  const [kept, setKept] = useState<string[]>(state === "crowded" ? crowdedPaths : []);
  const [openPlugins, setOpenPlugins] = useState<PluginView[]>([]);
  const [terminalInput, setTerminalInput] = useState("");
  const [opened, setOpened] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [treeShown, setTreeShown] = useState(true);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [target, setTarget] = useState<LineTarget | null>(null);
  const [wrap, setWrap] = useState(true);
  const [markdownPreview, setMarkdownPreview] = useState(false);
  const [drafts, setDrafts] = useState<ReviewDraft[]>(hasPreview ? [{ path: linkedPath, line: linkedLine, text: "Keep these comments until the message echo confirms delivery.", saved: true }] : []);
  const [changeDraft, setChangeDraft] = useState("Can we keep the retry explicit?");
  const [sent, setSent] = useState<ReviewDraft[]>([]);
  const [notice, setNotice] = useState("");

  const tabs: Tab[] = [
    ...panels,
    ...kept.map(path => ({ key: fileKey(path), path, panel: "files" as const, label: path })),
    ...(preview ? [{ key: fileKey(preview), path: preview, panel: "files" as const, label: preview, preview: true }] : []),
    ...openPlugins.map(id => ({ key: id, panel: id, label: pluginViews.find(view => view.id === id)!.label })),
  ];
  const path = tabs.find(tab => tab.key === active)?.path;
  const isChanges = active === "changes";
  const isFiles = active === "files" || !!path;
  const activePlugin = openPlugins.find(id => id === active);
  const saved = drafts.filter(draft => draft.saved);
  const savedFiles = new Set(saved.map(draft => draft.path)).size;

  function select(key: string) {
    if (key !== active) {
      setTarget(null);
      setMarkdownPreview(false);
      setNotice("");
    }
    setActive(key);
    setOverlayOpen(false);
  }
  function openFile(next: string, line?: number) {
    if (!kept.includes(next)) setPreview(next);
    select(fileKey(next));
    setNotice("");
    if (line !== undefined) {
      setTarget({ path: next, line });
      setMarkdownPreview(false);
    }
    setOpened(true);
  }
  function keepFile(next: string) {
    setKept(current => [...current, next]);
    setPreview(null);
    requestAnimationFrame(() => document.getElementById(tabId(fileKey(next)))?.focus());
  }
  function openPlugin(id: PluginView) {
    setOpenPlugins(current => current.includes(id) ? current : [...current, id]);
    select(id);
    requestAnimationFrame(() => document.getElementById(tabId(id))?.focus());
  }
  function closeTab(key: string) {
    const index = tabs.findIndex(tab => tab.key === key);
    const path = tabs[index]?.path;
    if (!path) setOpenPlugins(current => current.filter(id => id !== key));
    else if (preview === path) setPreview(null);
    else setKept(current => current.filter(item => item !== path));
    const next = active === key ? tabs[index - 1]?.key ?? "files" : active;
    select(next);
    requestAnimationFrame(() => document.getElementById(tabId(next))?.focus());
  }

  return <div className="shell" onKeyDown={event => { if (event.key === "Escape") setOverlayOpen(false); }}>
    <header>
      <Group gap="xs"><IconCode size={20} /><Text fw={600} size="sm">Pi Chat</Text><span className="project-label">pi-chat / Files and shared tabs</span></Group>
      <Group gap={4} wrap="nowrap"><span className="preview-label">Mockup</span>
        {opened && <ActionIcon variant="subtle" color="gray" aria-label={expanded ? "Restore split view" : "Expand side panel"} onClick={() => setExpanded(!expanded)}>{expanded ? <IconArrowsMinimize size={18} /> : <IconArrowsMaximize size={18} />}</ActionIcon>}
        <ActionIcon variant="subtle" color="gray" aria-label="Toggle side panel" aria-expanded={opened} onClick={() => { setOpened(!opened); setExpanded(false); }}><IconLayoutSidebarRight size={19} /></ActionIcon>
      </Group>
    </header>
    <div className="workspace" data-panel={opened} data-expanded={expanded && opened}>
      <main className="chat"><div className="transcript">
        <div className="user-message">Where do we send review comments to the agent?</div>
        <div className="assistant-message">
          <Text size="sm">The sender captures the session and waits for a matching message echo before clearing drafts.</Text>
          <Text size="sm" mt="md"><Anchor href={`#${linkedPath}:${linkedLine}`} onClick={event => { event.preventDefault(); openFile(linkedPath, linkedLine); }}>{linkedPath}:{linkedLine}</Anchor></Text>
        </div>
        {sent.length > 0 && <div className="user-message batch">{sent.map(draft => `${draft.path}:${draft.line}\n${draft.text}`).join("\n\n")}</div>}
      </div><div className="composer"><Textarea variant="unstyled" aria-label="Message Pi" placeholder="Message Pi…" /></div></main>
      <aside className="viewer" hidden={!opened} aria-label="Side panel">
        <TabStrip tabs={tabs} active={active} onSelect={select} onKeep={keepFile} onClose={closeTab} onOpenPlugin={openPlugin} actions={!activePlugin && <>
          {isFiles && <>
            <ActionIcon className="tree-wide-toggle" variant="subtle" color="gray" aria-label="Toggle file tree" aria-expanded={treeShown} onClick={() => setTreeShown(!treeShown)}><IconListTree size={17} /></ActionIcon>
            <ActionIcon className="tree-overlay-toggle" variant="subtle" color="gray" aria-label="Toggle file tree" aria-expanded={overlayOpen} onClick={() => setOverlayOpen(!overlayOpen)}><IconListTree size={17} /></ActionIcon>
          </>}
          <ActionIcon variant="subtle" color="gray" aria-label={isChanges ? "Refresh changes" : "Refresh files"} onClick={() => setNotice(isChanges ? "Changes refreshed" : "Files refreshed")}><IconRefresh size={16} /></ActionIcon>
        </>} />
        <div className="panel-body">
          <section id="view-changes" className="changes-view" role="tabpanel" aria-labelledby={tabId("changes")} hidden={!isChanges}>
            <div className="file-heading"><Text size="sm" fw={600}>Working tree</Text><Text size="xs" c="dimmed">2 files changed</Text></div>
            <div className="changes-content">
              <Text fw={500} size="sm" mb={8}>{clientPath}</Text>
              <pre className="diff-sample">+ return waitForConfirmedMessage(client, sessionId, message);</pre>
              <Textarea label="Review draft" autosize value={changeDraft} onChange={event => setChangeDraft(event.currentTarget.value)} />
              {notice && <Text role="status" size="xs" mt="sm">{notice}</Text>}
            </div>
          </section>
          <section id="view-files" className="files-view" role="tabpanel" aria-labelledby={tabId(isFiles ? active : "files")} inert={!isFiles} data-inactive={!isFiles}>
            <div className="file-workspace" data-element="Files explorer and editor" data-tree-open={overlayOpen} data-tree-shown={treeShown}>
              <UnstyledButton className="explorer-scrim" aria-label="Close file tree" onClick={() => setOverlayOpen(false)} />
              <FileTree paths={paths} selected={path ?? ""} onSelect={openFile} />
              <SourcePane path={path} target={target} wrap={wrap} onWrap={() => setWrap(!wrap)} markdownPreview={markdownPreview} onMarkdownPreview={setMarkdownPreview}
                drafts={drafts.filter(draft => draft.path === path)}
                onDraft={draft => setDrafts(current => [...current.filter(item => item.path !== draft.path || item.line !== draft.line), draft])}
                onRemove={line => setDrafts(current => current.filter(draft => draft.path !== path || draft.line !== line))} />
            </div>
            <footer>
              <Text size="xs" c="dimmed" role="status">{notice || `${drafts.length} ${drafts.length === 1 ? "comment" : "comments"}${savedFiles > 1 ? ` across ${savedFiles} files` : ""}`}</Text>
              <Button size="xs" variant="light" color="gray" disabled={!saved.length || drafts.some(draft => !draft.saved)} onClick={() => { setSent(saved); setDrafts([]); setNotice("Comments sent in mock conversation"); }}>Send comments</Button>
            </footer>
          </section>
          <PluginViews active={activePlugin} input={terminalInput} onInput={setTerminalInput} />
        </div>
      </aside>
    </div>
  </div>;
}
