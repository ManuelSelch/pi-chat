import { useEffect, useRef, useState } from "react";
import { ActionIcon } from "@mantine/core";
import { IconCode, IconFiles, IconGitCompare, IconListTree } from "@tabler/icons-react";
import { Explorer } from "./Explorer";
import { initialPath, overflow, sample } from "./data";

const code = [
  'import { useState } from "react";',
  'import { FileExplorer } from "./file-explorer";',
  '',
  'export function FileBrowser({ files, onSelect }) {',
  '  const [selected, setSelected] = useState(files[0]?.path);',
  '',
  '  function select(path: string) {',
  '    setSelected(path);',
  '    onSelect(path);',
  '  }',
  '',
  '  return (',
  '    <FileExplorer',
  '      files={files}',
  '      selected={selected}',
  '      onSelect={select}',
  '    />',
  '  );',
  '}',
];

export function SidebarPreview({ changes, full, narrow }: { changes: boolean; full: boolean; narrow: boolean }) {
  const items = full ? [...sample, ...overflow] : sample;
  const [selected, setSelected] = useState(initialPath);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [preferredWidth, setWidth] = useState<number>();
  const [available, setAvailable] = useState(0);
  const pane = useRef<HTMLDivElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const min = changes ? 280 : 135;
  const max = Math.max(min, Math.floor(available * (changes ? .45 : .40)));
  const base = changes ? (available > 1100 ? 390 : 310) : 180;
  const clamp = (width: number) => Math.min(max, Math.max(min, width));
  const width = clamp(preferredWidth ?? base);
  const overlay = available <= (changes ? 760 : 620);
  const file = selected.split("/").at(-1);
  const shown = items.filter(item => item.path.toLowerCase().includes(query.trim().toLowerCase()));
  const active = shown.find(item => item.path === selected) ?? shown[0];
  const totals = shown.reduce((sum, item) => [sum[0]! + item.added, sum[1]! + item.removed], [0, 0]);

  useEffect(() => {
    const node = pane.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setAvailable(entry!.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (open && overlay) sidebar.current?.querySelector<HTMLElement>("input, button")?.focus();
    if (!overlay && open) setOpen(false);
  }, [open, overlay]);

  function close() {
    setOpen(false);
    if (open && overlay) toggle.current?.focus();
  }

  return <main className="stage" data-narrow={narrow}>
    <header className="appbar"><span className="brand">π</span><strong>Pi Chat</strong><span className="project">studio-pilot</span></header>
    <header className="panel-tabs">
      <span className="panel-tab" data-active={changes}><IconGitCompare size={15}/>Changes</span>
      <span className="panel-tab" data-active={!changes}><IconFiles size={15}/>Files</span>
    </header>
    <div className="browser" ref={pane} data-overlay={overlay} data-open={open} data-dragging={dragging}
      onKeyDown={event => { if (event.key === "Escape" && open) close(); }}>
      {open && overlay && <button className="backdrop" tabIndex={-1} aria-label="Close file tree" onClick={close}/>}
      <aside className="sidebar" id="explorer" ref={sidebar} style={{ width }} data-element="File tree sidebar">
        <Explorer changes={changes} files={items} selected={active?.path ?? ""} query={query} onQuery={setQuery} onSelect={path => { setSelected(path); close(); }}/>
      </aside>
      {!overlay && <div role="separator" aria-orientation="vertical" aria-label="Resize file tree" aria-controls="explorer"
        aria-valuemin={min} aria-valuemax={max} aria-valuenow={width} aria-valuetext={`${width} pixels`} tabIndex={0}
        className="splitter" data-element="Full-height resize separator"
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.currentTarget.focus();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, width };
          setDragging(true);
        }}
        onPointerMove={event => {
          if (drag.current) setWidth(clamp(drag.current.width + event.clientX - drag.current.x));
        }}
        onLostPointerCapture={() => { drag.current = null; setDragging(false); }}
        onKeyDown={event => {
          const step = event.shiftKey ? 32 : 8;
          const targets: Record<string, number> = { ArrowLeft: width - step, ArrowRight: width + step, Home: min, End: max };
          const target = targets[event.key];
          if (target === undefined) return;
          event.preventDefault();
          setWidth(clamp(target));
        }}/>}
      <section className="file-pane">
        <header className="file-header">
          {overlay && <ActionIcon ref={toggle} aria-label="Toggle file tree" aria-controls="explorer" aria-expanded={open} variant="subtle" color="gray" onClick={() => open ? close() : setOpen(true)}><IconListTree size={17}/></ActionIcon>}
          <IconCode size={17} className="file-icon"/>
          <span className="identity"><strong>{active?.path.split("/").at(-1) ?? file}</strong><small>{(active?.path ?? selected).split("/").slice(0, -1).join("/")}</small></span>
        </header>
        {changes && !active ? <p className="empty">No matching diffs</p> :
          <div className="source" aria-label={changes ? "Example diff" : "Example source"}>
            {changes && <div className="hunk">@@ −1,19 +1,19 @@</div>}
            {code.map((line, i) => <div key={i} className="code-line" data-tone={changes ? i === 4 ? "removed" : i >= 6 && i <= 9 ? "added" : undefined : undefined}><span>{i + 1}</span><code>{line || " "}</code></div>)}
          </div>}
      </section>
    </div>
    {changes && <footer><span>{shown.length} {shown.length === 1 ? "file" : "files"} changed</span><span className="added">+{totals[0]}</span><span className="removed">−{totals[1]}</span></footer>}
  </main>;
}
