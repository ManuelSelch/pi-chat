import { useRef, useState, type ReactNode } from "react";
import { ActionIcon, Button, Group, SegmentedControl, Slider, Textarea, UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight, IconCode, IconFile, IconFolder, IconGitBranch, IconGitCompare, IconListTree, IconTextWrap } from "@tabler/icons-react";
import { files, stats, type DiffFile } from "./data";

function Counts({ added, removed }: { added: number; removed: number }) {
  return <span className="counts"><span className="added">+{added}</span><span className="removed">−{removed}</span></span>;
}

function Volume({ added, removed }: { added: number; removed: number }) {
  const scale = 132;
  return <span className="volume" aria-hidden="true"><i style={{width: `${Math.min(100, added / scale * 100)}%`}}/><b style={{width: `${Math.min(100, removed / scale * 100)}%`}}/></span>;
}

function ChangeTree({ selected, onSelect }: { selected: string; onSelect(path: string): void }) {
  const [closed, setClosed] = useState(new Set<string>());
  function render(prefix = "", depth = 0): ReactNode {
    const children = [...new Set(files.filter(f => f.path.startsWith(prefix)).map(f => f.path.slice(prefix.length).split("/")[0]))];
    return children.map(name => {
      const path = prefix + name;
      const descendants = files.filter(f => f.path.startsWith(path + "/"));
      const folder = descendants.length > 0;
      const file = files.find(f => f.path === path);
      const totals = stats(folder ? descendants : [file!]);
      const open = !closed.has(path);
      return <li key={path}><UnstyledButton className="tree-row" style={{paddingLeft: 10 + depth * 12}} aria-expanded={folder ? open : undefined} aria-current={selected === path ? "page" : undefined} aria-label={`${path}, ${totals.added} added, ${totals.removed} deleted`} onClick={() => {
        if (!folder) { onSelect(path); return; }
        setClosed(current => { const next = new Set(current); next.has(path) ? next.delete(path) : next.add(path); return next; });
      }}>
        {folder ? open ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/> : <span className="chevron-spacer"/>}
        {folder ? <IconFolder size={14}/> : <IconFile size={14}/>}
        <span className="tree-name">{name}</span>
        {!folder && <span className={`status status-${file!.status}`}>{file!.status}</span>}
        <Counts {...totals}/><Volume {...totals}/>
      </UnstyledButton>{folder && open && <ul>{render(path + "/", depth + 1)}</ul>}</li>;
    });
  }
  return <nav className="file-tree" aria-label="Changed files"><div className="tree-caption"><span>{files.length} changed files</span><span>Lines changed</span></div><ul>{render()}</ul></nav>;
}

function FilePanel({ file, collapsed, onToggle }: { file: DiffFile; collapsed: boolean; onToggle(): void }) {
  let old = file.start, next = file.start;
  const name = file.path.split("/").at(-1);
  const parent = file.path.slice(0, file.path.lastIndexOf("/"));
  return <section className="file-panel" id={file.path} data-file={file.path}>
    <div className="file-header">
      <UnstyledButton className="file-toggle" onClick={onToggle} aria-expanded={!collapsed} aria-label={`${collapsed ? "Expand" : "Collapse"} ${file.path}`}>
        {collapsed ? <IconChevronRight size={16}/> : <IconChevronDown size={16}/>}
        <IconFile className="file-icon" size={18}/><span className="file-identity"><strong>{name}</strong><span>{file.path.includes("/") ? parent : "Project root"}</span></span>
      </UnstyledButton>
      <span className={`file-status status-${file.status}`}>{file.status === "A" ? "Added" : "Modified"}</span>
      <Counts added={file.added} removed={file.removed}/>
    </div>
    {!collapsed && <div className="patch"><div className="hunk">@@ −{file.start},12 +{file.start},16 @@</div>{file.lines.map((line, i) => {
      const type = line[0] === "+" ? "add" : line[0] === "-" ? "remove" : "context";
      const before = type === "add" ? "" : old++;
      const after = type === "remove" ? "" : next++;
      return <div key={i} className={`code-line ${type}`}><span className="line-number">{before}</span><span className="line-number">{after}</span><span className="line-sign">{line[0]}</span><code>{line.slice(1) || " "}</code></div>;
    })}</div>}
  </section>;
}

function Transcript() {
  return <section className="transcript" aria-label="Conversation transcript"><div className="messages"><div className="user-message">Make it easier to distinguish files and find the biggest changes.</div><div className="assistant-message"><p>I’m updating the shared file tree and diff headers.</p><div className="tool-result"><IconCode size={14}/><span>Read 7 files</span></div><p>The largest change is in <code>file-navigation.test.ts</code>. Folder totals help you spot it without opening every file.</p></div><div className="user-message">Keep the transcript next to the review.</div><div className="assistant-message"><p>The viewer adapts to the space available. You can keep reviewing without leaving this conversation.</p></div></div><div className="composer"><Textarea aria-label="Mock message draft" placeholder="Message Pi…" variant="unstyled" minRows={2} autosize/><span>Claude Sonnet</span></div></section>;
}

export function DiffHotspots() {
  const query = new URLSearchParams(location.search);
  const [layout, setLayout] = useState(query.get("layout") === "full" ? "full" : "split");
  const [panelWidth, setPanelWidth] = useState(() => {
    const width = Number(query.get("width") ?? 48);
    return Number.isFinite(width) ? Math.min(80, Math.max(30, width)) : 48;
  });
  const [selected, setSelected] = useState(files[0].path);
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const [treeOpen, setTreeOpen] = useState(false);
  const [wrap, setWrap] = useState(true);
  const stream = useRef<HTMLDivElement>(null);
  const totals = stats(files);
  function jump(path: string) {
    setSelected(path); setTreeOpen(false);
    const panel = document.getElementById(path);
    if (panel && stream.current) stream.current.scrollTop += panel.getBoundingClientRect().top - stream.current.getBoundingClientRect().top - 16;
  }
  return <div className="shell">
    <header className="shell-header"><Group gap={9}><IconCode size={20}/><strong>Pi Chat</strong><span className="project">pi-chat / feat-diff-viewer-files</span></Group><Group className="preview-controls" gap={14}>{layout === "split" && <div className="width-control"><span>Viewer {panelWidth}%</span><Slider aria-label="Viewer width" value={panelWidth} onChange={setPanelWidth} min={30} max={80} size="xs" color="gray" label={value => `${value}%`}/></div>}<SegmentedControl aria-label="Preview layout" size="xs" value={layout} onChange={setLayout} data={[{label:"Split",value:"split"},{label:"Full",value:"full"}]}/><span className="mock-label">Mockup</span></Group></header>
    <div className="review-layout" data-layout={layout}>
    {layout === "split" && <Transcript/>}
    <aside className="viewer" aria-label="Changes viewer" style={{width: layout === "split" ? `${panelWidth}%` : "100%"}} onKeyDown={event => { if (event.key === "Escape") setTreeOpen(false); }}>
    <div className="view-tabs"><span className="active"><IconGitCompare size={16}/>Changes</span><span className="inactive"><IconFile size={16}/>Files</span></div>
    <div className="toolbar"><ActionIcon className="tree-toggle" variant="subtle" color="gray" aria-label="Toggle changed files" aria-expanded={treeOpen} onClick={() => setTreeOpen(!treeOpen)}><IconListTree size={18}/></ActionIcon><SegmentedControl size="xs" value="working" data={[{label:"Working tree",value:"working"}]}/><span className="branch"><IconGitBranch size={14}/>feat-diff-viewer-files</span><div className="toolbar-right"><Counts {...totals}/><ActionIcon variant={wrap ? "light" : "subtle"} color="gray" aria-label="Wrap lines" aria-pressed={wrap} onClick={() => setWrap(!wrap)}><IconTextWrap size={17}/></ActionIcon><Button variant="subtle" size="compact-xs" color="gray" onClick={() => setCollapsed(collapsed.size === files.length ? new Set() : new Set(files.map(f => f.path)))}>{collapsed.size === files.length ? "Expand all" : "Collapse all"}</Button></div></div>
    <div className="workspace" data-tree-open={treeOpen} data-wrap={wrap}>
      {treeOpen && <UnstyledButton className="tree-backdrop" aria-label="Close tree" onClick={() => setTreeOpen(false)}/>}
      <ChangeTree selected={selected} onSelect={jump}/>
      <main className="diff-stream" ref={stream} tabIndex={0} aria-label="File diffs" onScroll={() => {
        const container = stream.current;
        if (!container) return;
        const top = container.getBoundingClientRect().top;
        const panel = [...container.children].find(el => el.getBoundingClientRect().bottom > top + 90);
        if (panel) setSelected(panel.getAttribute("data-file")!);
      }}>
        {files.map(file => <FilePanel key={file.path} file={file} collapsed={collapsed.has(file.path)} onToggle={() => setCollapsed(current => {const next = new Set(current); next.has(file.path) ? next.delete(file.path) : next.add(file.path); return next;})}/>)}
      </main>
    </div>
    </aside>
    </div>
  </div>;
}
