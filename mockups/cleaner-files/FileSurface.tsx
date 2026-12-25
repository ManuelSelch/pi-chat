import { useState } from "react";
import { ActionIcon, SegmentedControl, UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight, IconCode, IconEye, IconFileCode, IconGitCompare, IconJson, IconMarkdown } from "@tabler/icons-react";
import { filename, parent, type Sample } from "./data";

export function FileGlyph({ kind }: { kind: Sample["kind"] }) {
  const Glyph = kind === "markdown" ? IconMarkdown : kind === "config" ? IconJson : IconFileCode;
  return <Glyph size={16} className={`file-icon kind-${kind}`} aria-hidden="true" />;
}

export function Counts({ file }: { file: Sample }) {
  return <span className="counts"><span>+{file.added}</span><span>−{file.removed}</span></span>;
}

interface HeaderProps {
  file: Sample;
  changes?: boolean;
  collapsed?: boolean;
  onCollapse?(): void;
  preview?: boolean;
  onPreview?(): void;
}

export function FileHeader({ file, changes, collapsed, onCollapse, preview, onPreview }: HeaderProps) {
  const directory = parent(file.path);
  const identity = <>
    {onCollapse && (collapsed ? <IconChevronRight size={14} /> : <IconChevronDown size={14} />)}
    <FileGlyph kind={file.kind} />
    <span className="filename">{filename(file.path)}</span>
    {directory && <span className="parent-path">{directory}</span>}
  </>;
  return <header className="file-header" data-element="Compact file header">
    <div className="file-header-row">
      {onCollapse
        ? <UnstyledButton className="identity" aria-expanded={!collapsed} aria-label={`${collapsed ? "Expand" : "Collapse"} ${file.path}`} onClick={onCollapse}>{identity}</UnstyledButton>
        : <div className="identity" aria-label={file.path}>{identity}</div>}
      {changes && <Counts file={file} />}
      {onPreview && <div className="mode-control" role="group" aria-label="Markdown view">
        <ActionIcon size={24} variant={preview ? "subtle" : "light"} color="gray" aria-pressed={!preview} aria-label={changes ? "Diff" : "Source"}
          onClick={() => { if (preview) onPreview(); }}>{changes ? <IconGitCompare size={14} /> : <IconCode size={14} />}</ActionIcon>
        <ActionIcon size={24} variant={preview ? "light" : "subtle"} color="gray" aria-pressed={!!preview} aria-label="Preview"
          onClick={() => { if (!preview) onPreview(); }}><IconEye size={14} /></ActionIcon>
      </div>}
    </div>
    {changes && file.oldPath && <div className="rename" aria-label={`Renamed from ${file.oldPath}`}>From {file.oldPath}</div>}
  </header>;
}

export function CodeRows({ file, diff = false, wrap }: { file: Sample; diff?: boolean; wrap: boolean }) {
  const offset = file.kind === "config" ? 2 : 3;
  const rows = file.lines.map((line, index) => {
    const changed = index >= offset && index < offset + file.added;
    const before = index === offset ? Array.from({ length: file.removed }, () => ({ line: file.kind === "markdown" ? "Browse the repository from the Files panel." : "  return renderSource(file);", tone: "removed", mark: "−", number: index + 1 })) : [];
    return [...(diff ? before : []), { line, tone: diff && changed ? "added" : "", mark: diff && changed ? "+" : "", number: index + 1 }];
  }).flat();
  return <div className="code-surface" data-wrap={wrap} data-element={diff ? "Diff lines" : "Source lines"}>
    {diff && <div className="hunk">@@ −1,{file.lines.length - file.added + file.removed} +1,{file.lines.length} @@</div>}
    {rows.map(({ line, tone, mark, number }, index) => <div className="code-row" data-tone={tone} key={index}>
      <span className="gutter" aria-hidden="true">{number}{diff && <span>{mark}</span>}</span><code>{line || " "}</code>
    </div>)}
  </div>;
}

export function MarkdownDocument({ changes }: { changes: boolean }) {
  const [revision, setRevision] = useState("after");
  return <>
    {changes && <div className="revision-row"><SegmentedControl aria-label="Document revision" size="xs" value={revision} onChange={setRevision}
      data={[{ label: "Before", value: "before" }, { label: "After", value: "after" }]} /></div>}
    <article className="markdown-body">
      <h2>Reviewing project files</h2>
      {revision === "before" ? <p>Browse the repository from the Files panel.</p> : <>
        <p>Browse the working tree in Files or review edits in Changes.</p>
        <ul><li>Use Preview to read Markdown as a document.</li><li>Use Diff to inspect and comment on individual changes.</li></ul>
      </>}
    </article>
  </>;
}
