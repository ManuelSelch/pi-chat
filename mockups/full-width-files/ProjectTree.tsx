import { SegmentedControl, UnstyledButton } from "@mantine/core";
import { IconBook, IconBraces, IconChevronDown, IconChevronRight, IconCode, IconFolder, IconFolderOpen, IconListTree, IconTestPipe } from "@tabler/icons-react";
import { paths } from "../files-tab-strip/demo";

export type Organization = "folders" | "categories";

interface Props {
  organization: Organization;
  onOrganization(value: Organization): void;
  expanded: ReadonlySet<string>;
  onToggle(key: string): void;
  onOpen(path: string): void;
  active?: string;
}

export const initialExpansion = ["folders:docs", "folders:src", "folders:src/review", "categories:Source"];

function category(path: string) {
  if (path.startsWith("tests/")) return "Tests";
  if (path.startsWith("docs/") || path.endsWith(".md")) return "Docs";
  if (path.startsWith("src/")) return "Source";
  return "Config";
}

export function ProjectTree(p: Props) {
  const entries = (files: string[], prefix: string, depth: number, scope: string) => {
    const names = [...new Set(files.map(path => path.slice(prefix.length).split("/")[0]!))];
    const isFolder = (name: string) => files.some(path => path.startsWith(prefix + name + "/"));
    names.sort((a, b) => Number(isFolder(b)) - Number(isFolder(a)) || a.localeCompare(b));
    return <ul>{names.map(name => {
      const path = prefix + name;
      const folder = isFolder(name);
      const key = scope + ":" + path;
      const expanded = p.expanded.has(key);
      const kind = category(path);
      const Glyph = folder ? expanded ? IconFolderOpen : IconFolder : kind === "Docs" ? IconBook : kind === "Tests" ? IconTestPipe : kind === "Config" ? IconBraces : IconCode;
      return <li key={path}>
        <UnstyledButton className="tree-row" data-category={kind.toLowerCase()} style={{ paddingLeft: 10 + depth * 14 }}
          aria-label={path} aria-expanded={folder ? expanded : undefined} aria-current={p.active === path ? "page" : undefined}
          onClick={() => folder ? p.onToggle(key) : p.onOpen(path)}>
          {folder ? expanded ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/> : <span className="tree-spacer"/>}
          <Glyph size={14}/><span className="tree-name">{name}</span>
        </UnstyledButton>
        {folder && expanded && entries(files.filter(file => file.startsWith(path + "/")), path + "/", depth + 1, scope)}
      </li>;
    })}</ul>;
  };

  return <nav className="file-tree full-files-tree" aria-label="Project files" data-element="Project file tree">
    <div className="full-files-organization">
      <SegmentedControl aria-label="File organization" size="xs" value={p.organization} onChange={value => p.onOrganization(value as Organization)}
        bg="transparent" withItemsBorders={false} data={[
          { value: "folders", label: <span aria-label="Folders"><IconListTree size={15}/></span> },
          { value: "categories", label: <span aria-label="Categories"><IconCode size={15}/></span> },
        ]}/>
    </div>
    {p.organization === "folders" ? entries(paths, "", 0, "folders") :
      ["Source", "Tests", "Docs", "Config"].map(group => {
        const key = "categories:" + group;
        const expanded = p.expanded.has(key);
        return <section key={group}>
          <UnstyledButton className="tree-row category-row" aria-expanded={expanded} onClick={() => p.onToggle(key)}>
            {expanded ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/>} {group}
          </UnstyledButton>
          {expanded && entries(paths.filter(path => category(path) === group), "", 1, key)}
        </section>;
      })}
  </nav>;
}
