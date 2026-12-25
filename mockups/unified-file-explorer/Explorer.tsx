import type { Ref } from "react";
import { Input, SegmentedControl, UnstyledButton } from "@mantine/core";
import { IconBook2, IconChevronRight, IconCode, IconFolder, IconFolderOpen, IconSearch, IconSettings, IconTestPipe } from "@tabler/icons-react";
import { statusLabels, type ProjectFile } from "./data";

export type Organization = "folders" | "categories";
type Node = { name: string; key: string; children?: Node[]; file?: ProjectFile };
const glyphs = { Source: IconCode, Tests: IconTestPipe, Docs: IconBook2, Config: IconSettings };

function buildTree(files: ProjectFile[], organization: Organization): Node[] {
  const root: Node[] = [];
  for (const file of files) {
    const parts = file.path.split("/");
    const name = parts.pop()!;
    const parents = organization === "folders" ? parts : [file.kind, ...parts];
    let level = root;
    let key = organization;
    for (const parent of parents) {
      key += "/" + parent;
      let node = level.find(item => item.key === key);
      if (!node) {
        node = { name: parent, key, children: [] };
        level.push(node);
      }
      level = node.children!;
    }
    level.push({ name, key: file.path, file });
  }
  return root;
}

export function FileGlyph({ file }: { file: ProjectFile }) {
  const Glyph = glyphs[file.kind];
  return <Glyph size={15} stroke={1.6} className={`kind-${file.kind}`} aria-hidden="true"/>;
}

interface Props {
  navigationRef: Ref<HTMLElement>;
  changes: boolean;
  files: ProjectFile[];
  selected: string | null;
  query: string;
  onQuery(value: string): void;
  organization: Organization;
  onOrganization(value: Organization): void;
  expanded: Set<string>;
  onToggle(key: string): void;
  onSelect(path: string): void;
  onScroll(top: number): void;
}

export function Explorer(props: Props) {
  const { changes, selected, organization, query, expanded } = props;
  const search = query.trim().toLowerCase();
  const shown = props.files.filter(file => file.path.toLowerCase().includes(search));

  function renderNodes(nodes: Node[]) {
    return <ul>{nodes.map(node => {
      if (node.file) {
        const { file } = node;
        return <li key={node.key}>
          <UnstyledButton className="explorer-row file-row" aria-current={selected === file.path || undefined}
            aria-label={changes && file.status ? `${file.path}, ${statusLabels[file.status]}` : file.path} onClick={() => props.onSelect(file.path)}>
            <FileGlyph file={file}/><span className="row-name">{node.name}</span>
            {changes && file.status && <span className="git-mark" data-status={file.status} aria-hidden="true">{file.status}</span>}
          </UnstyledButton>
        </li>;
      }
      const open = !!search || expanded.has(node.key);
      const Folder = open ? IconFolderOpen : IconFolder;
      return <li key={node.key}>
        <UnstyledButton className="explorer-row folder-row" aria-expanded={open} onClick={() => { if (!search) props.onToggle(node.key); }}>
          <IconChevronRight className="disclosure" size={11}/><Folder size={15} stroke={1.6}/><span className="row-name">{node.name}</span>
        </UnstyledButton>
        {open && renderNodes(node.children!)}
      </li>;
    })}</ul>;
  }

  return <aside id="project-explorer" className="explorer" data-element="Shared explorer sidebar">
    <header className="explorer-heading">
      <span>{changes ? "Changed files" : "Project files"}</span><span className="file-count">{props.files.length}</span>
    </header>
    <div className="explorer-tools">
      <Input size="xs" value={query} onChange={event => props.onQuery(event.currentTarget.value)}
        placeholder="Filter files" aria-label="Filter files" leftSection={<IconSearch size={14}/>}/>
      <SegmentedControl fullWidth size="xs" aria-label="Organize files" value={organization} onChange={props.onOrganization}
        data={[{ label:"Folders", value:"folders" }, { label:"Categories", value:"categories" }]}/>
    </div>
    <nav ref={props.navigationRef} className="tree-scroll" aria-label={changes ? "Changed files" : "Project files"}
      onScroll={event => props.onScroll(event.currentTarget.scrollTop)} data-element="File tree rows">
      {shown.length ? renderNodes(buildTree(shown, organization)) :
        <p className="tree-empty">{search ? "No matching files" : "No changed files"}</p>}
    </nav>
  </aside>;
}
