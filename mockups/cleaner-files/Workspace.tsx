import { Button, TextInput, UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconSearch } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { CodeRows, Counts, FileGlyph, FileHeader, MarkdownDocument } from "./FileSurface";
import { AppBar, ViewerToolbar, type View } from "./ViewerToolbar";
import { filename, parent, samples, type Sample } from "./data";

function Explorer({ changes, files, active, query, onQuery, onSelect }: {
  changes: boolean; files: Sample[]; active: string; query: string; onQuery(query: string): void; onSelect(file: Sample): void;
}) {
  const groups = [...new Set(files.map(file => file.group))];
  return <nav aria-label={changes ? "Changed files" : "Project files"}>
    {changes && <TextInput className="filter" size="xs" leftSection={<IconSearch size={14} />} placeholder="Filter files by path"
      aria-label="Filter files by path" value={query} onChange={event => onQuery(event.currentTarget.value)} />}
    {groups.map(group => <section key={group} className="tree-group">
      <h2>{group}</h2>
      {files.filter(file => file.group === group).map(file => <UnstyledButton
        className="tree-item" key={file.path} aria-current={file.path === active ? "true" : undefined}
        aria-label={file.path} onClick={() => onSelect(file)}>
        <FileGlyph kind={file.kind} />
        <span className="tree-name"><strong>{filename(file.path)}</strong><small>{parent(file.path)}</small></span>
        {changes && <Counts file={file} />}
      </UnstyledButton>)}
    </section>)}
    {!files.length && <p className="empty">No matching files</p>}
  </nav>;
}

export function Workspace({ state }: { state: string | null }) {
  const [view, setView] = useState<View>(state === "files" || state === "split" ? "files" : "changes");
  const [split, setSplit] = useState(state === "split");
  const [narrow, setNarrow] = useState(state === "split");
  const [docked, setDocked] = useState(true);
  const [overlay, setOverlay] = useState(false);
  const [wrap, setWrap] = useState({ files: true, changes: true });
  const [selected, setSelected] = useState({ files: samples[0]!, changes: samples[0]! });
  const [preview, setPreview] = useState<Sample | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState("");
  const pane = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const treeRef = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLElement>());
  const changes = view === "changes";
  const active = selected[view];
  const tree = narrow ? overlay : docked;
  const files = changes ? samples.filter(file => file.path.toLowerCase().includes(query.trim().toLowerCase())) : samples;

  useEffect(() => {
    const element = pane.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setNarrow(entry!.contentRect.width < 760));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { if (!narrow) setOverlay(false); }, [narrow]);
  useEffect(() => {
    if (narrow && overlay) treeRef.current?.querySelector<HTMLElement>("input, button")?.focus();
  }, [narrow, overlay]);

  function closeOverlay() {
    if (!narrow || !overlay) return;
    setOverlay(false);
    toggle.current?.focus();
  }

  function select(file: Sample) {
    setSelected(current => ({ ...current, [view]: file }));
    if (!changes || preview?.path !== file.path) setPreview(null);
    closeOverlay();
    if (changes && !preview) cards.current.get(file.path)?.scrollIntoView({ block: "start" });
    if (changes && preview && preview.path !== file.path) {
      requestAnimationFrame(() => cards.current.get(file.path)?.scrollIntoView({ block: "start" }));
    }
  }

  return <main className="app">
    <AppBar split={split} onSplit={() => setSplit(!split)} />
    <div className="workspace" data-split={split}>
      {split && <aside className="chat" aria-label="Conversation">
        <p className="chat-request">Can you review the file viewer changes?</p>
        <p>I’ve opened Files beside the conversation so you can browse the source.</p>
      </aside>}
      <section ref={pane} className="viewer" data-narrow={narrow} aria-label="Files and Changes"
        onKeyDown={event => { if (event.key === "Escape") closeOverlay(); }}>
        <ViewerToolbar view={view} tree={tree} treeToggle={toggle}
          onView={next => { setView(next); setPreview(null); setRefresh(""); closeOverlay(); }}
          onTree={() => { if (!narrow) setDocked(!docked); else if (overlay) closeOverlay(); else setOverlay(true); }}
          onRefresh={() => setRefresh(changes ? "Changes refreshed" : "Files refreshed")}
          wrap={wrap[view]} onWrap={() => setWrap(current => ({ ...current, [view]: !current[view] }))} preview={!!preview} />
        {changes && <div className="comparison">
          <span>Branch <IconChevronDown size={12} /></span>
          <span><small>Against</small> main <IconChevronDown size={12} /></span>
          {!tree && query && <Button variant="subtle" color="gray" size="compact-xs" onClick={() => setQuery("")}>Clear filter</Button>}
        </div>}
        <div className="browser" data-changes={changes}>
          {narrow && tree && <button className="scrim" aria-label="Close file tree" tabIndex={-1} onClick={closeOverlay} />}
          <div className="tree" ref={treeRef} id="file-tree" hidden={!tree} data-element="Left file tree">
            <Explorer changes={changes} files={files} active={active.path} query={query} onQuery={setQuery} onSelect={select} />
          </div>
          <div className={changes ? "content diff-content" : "content source-content"} inert={narrow && tree}>
            {changes ? <>
              <div className="diff-stream" hidden={!!preview} aria-label="All file diffs">
                {files.map(file => <section className="diff-card" key={file.path} ref={element => {
                  if (element) cards.current.set(file.path, element);
                  else cards.current.delete(file.path);
                }}>
                  <FileHeader file={file} changes collapsed={collapsed.includes(file.path)}
                    onCollapse={() => setCollapsed(current => current.includes(file.path) ? current.filter(path => path !== file.path) : [...current, file.path])}
                    onPreview={file.kind === "markdown" ? () => { setSelected(current => ({ ...current, changes: file })); setPreview(file); } : undefined} />
                  {!collapsed.includes(file.path) && <CodeRows file={file} diff wrap={wrap.changes} />}
                </section>)}
                {!files.length && <p className="empty">No matching diffs</p>}
              </div>
              {preview && <section className="diff-stream preview-pane" aria-label="Markdown preview">
                <FileHeader file={preview} changes preview onPreview={() => setPreview(null)} />
                <MarkdownDocument changes />
              </section>}
            </> : <>
              <FileHeader file={active} preview={!!preview} onPreview={active.kind === "markdown" ? () => setPreview(preview ? null : active) : undefined} />
              {preview ? <MarkdownDocument changes={false} /> : <CodeRows file={active} wrap={wrap.files} />}
            </>}
          </div>
        </div>
        <footer className="status" role="status">{refresh || (changes ? `${files.length} changed files` : "")}</footer>
      </section>
    </div>
  </main>;
}
