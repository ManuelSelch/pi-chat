import { useState } from "react";
import { SegmentedControl, TextInput, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { IconBook, IconChevronRight, IconCode, IconFolder, IconFolderOpen, IconLayoutList, IconSearch, IconSettings, IconTestPipe } from "@tabler/icons-react";
import { buildTree, collapsePath, descendants, kinds, type Branch, type Entry } from "./data";

const kindIcons = { Source: IconCode, Tests: IconTestPipe, Docs: IconBook, Config: IconSettings };

function Metrics({ files, max, status }: { files: Entry[]; max: number; status?: Entry["status"] }) {
  const { added, removed } = files.reduce((total, file) => ({ added: total.added + file.added, removed: total.removed + file.removed }), { added: 0, removed: 0 });
  const volume = added + removed;
  return <span className="metrics" data-element="Change metrics">
    <span className="status" data-status={status}>{status}</span>
    <span className="added">+{added}</span><span className="removed">−{removed}</span>
    <span className="volume" aria-hidden="true"><span style={{ width: `${Math.min(1, volume / max) * 100}%` }}><i style={{ flex: added }}/><i style={{ flex: removed }}/></span></span>
  </span>;
}

interface Props { changes: boolean; files: Entry[]; selected: string; query: string; onQuery(value: string): void; onSelect(path: string): void }

export function Explorer({ changes, files, selected, query, onQuery, onSelect }: Props) {
  const [mode, setMode] = useState(changes ? "categories" : "folders");
  const [expansion, setExpansion] = useState<Record<string, boolean>>({});
  const visible = files.filter(file => file.path.toLowerCase().includes(query.trim().toLowerCase()));
  const max = Math.max(1, ...visible.map(file => file.added + file.removed));
  const isOpen = (key: string, initial: boolean) => expansion[key] ?? initial;
  const toggle = (key: string, initial: boolean) => setExpansion(current => ({ ...current, [key]: !(current[key] ?? initial) }));
  function renderBranch(branch: Branch, scope: string) {
    return <>
      {branch.folders.map(folder => {
        const node = changes || mode === "categories" ? collapsePath(folder) : folder;
        const key = scope + node.path;
        const open = isOpen(key, true);
        const Icon = open ? IconFolderOpen : IconFolder;
        const members = descendants(node);
        return <div key={node.path}>
          <UnstyledButton className="tree-row folder" data-element="Folder row" aria-label={`Folder ${node.path}`} aria-expanded={open} onClick={() => toggle(key, true)}>
            <IconChevronRight className="chevron" size={11}/><Icon size={15} stroke={1.65}/><span className="row-label">{node.name}</span>
            {changes ? <Metrics files={members} max={max}/> : mode === "categories" && <span className="file-count">{members.length}</span>}
          </UnstyledButton>
          {open && <div className="branch">{renderBranch(node, scope)}</div>}
        </div>;
      })}
      {branch.files.map(file => {
        const Icon = kindIcons[file.kind];
        return <UnstyledButton key={file.path} className="tree-row file" data-element="File row" aria-label={file.path} aria-current={file.path === selected ? "page" : undefined} onClick={() => onSelect(file.path)}>
          <span className="chevron"/><Icon className={`kind-${file.kind}`} size={14} stroke={1.6}/><span className="row-label">{file.path.split("/").at(-1)}</span>
          {changes && <Metrics files={[file]} max={max} status={file.status}/>}
        </UnstyledButton>;
      })}
    </>;
  }
  return <>
    <div className="tree-toolbar">
      {changes && <TextInput className="filter" aria-label="Filter files by path" placeholder="Filter files…" size="xs" value={query} onChange={event => onQuery(event.currentTarget.value)} leftSection={<IconSearch size={14}/>}/>}
      <SegmentedControl aria-label="File organization" fullWidth size="xs" value={mode} onChange={setMode} data={[
        { value: "folders", label: <><IconFolder size={15}/><VisuallyHidden>Folders</VisuallyHidden></> },
        { value: "categories", label: <><IconLayoutList size={15}/><VisuallyHidden>Categories</VisuallyHidden></> },
      ]}/>
    </div>
    <nav className="tree" tabIndex={0} aria-label={changes ? "Changed files" : "Project files"}>
      {!visible.length ? <p className="empty">No matching files</p> : mode === "folders" ? renderBranch(buildTree(visible), "folders:") : kinds.map(kind => {
        const members = visible.filter(file => file.kind === kind);
        if (!members.length) return null;
        const Icon = kindIcons[kind];
        const initial = kind === "Source" || (!changes && kind === "Config");
        const open = isOpen(kind, initial);
        return <section className="category" key={kind}>
          <UnstyledButton className="tree-row group" data-element="Category header" aria-label={kind} aria-expanded={open} onClick={() => toggle(kind, initial)}>
            <IconChevronRight className="chevron" size={11}/><Icon className={`kind-${kind}`} size={14}/><span className="row-label">{kind}<span className="group-count">{members.length}</span></span>
            {changes && <Metrics files={members} max={max}/>}
          </UnstyledButton>
          {open && <div className="branch">{renderBranch(buildTree(members), kind + ":")}</div>}
        </section>;
      })}
    </nav>
  </>;
}
