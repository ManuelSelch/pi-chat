export type Sample = {
  path: string;
  oldPath?: string;
  kind: "code" | "markdown" | "config";
  group: string;
  lines: readonly string[];
  added: number;
  removed: number;
};

export const samples: Sample[] = [
  {
    path: "plugins/file-viewer/src/web/components/FileViewerContainer.tsx",
    kind: "code", group: "Source", added: 2, removed: 1,
    lines: [
      'import { ActionIcon, Menu } from "@mantine/core";',
      'import { FileIdentity } from "@manuelselch/pi-code-review/navigation";',
      '',
      'export function FileViewerContainer({ file, preferences }: FileViewerProps) {',
      '  const { wrapLongLines, setWrapLongLines } = preferences;',
      '  const displayName = file.path.split("/").at(-1);',
      '',
      '  return <SourcePane file={file} title={displayName} wrap={wrapLongLines} onWrapChange={setWrapLongLines} preserveScrollPositionAcrossPreviewChanges />;',
      '}',
    ],
  },
  {
    path: "packages/code-review/src/navigation/ViewerOptions.tsx",
    oldPath: "packages/code-review/src/navigation/SourceToolbar.tsx",
    kind: "code", group: "Source", added: 1, removed: 1,
    lines: [
      'import { Menu } from "@mantine/core";',
      '',
      'export function ViewerOptions({ wrap, onWrap }: ViewerOptionsProps) {',
      '  return <Menu.Item onClick={onWrap}>Wrap long lines</Menu.Item>;',
      '}',
    ],
  },
  {
    path: "docs/guides/reviewing-project-files.md",
    kind: "markdown", group: "Docs", added: 2, removed: 1,
    lines: [
      '# Reviewing project files',
      '',
      'Browse the working tree in Files or review edits in Changes.',
      '',
      '- Use Preview to read Markdown as a document.',
      '- Use Diff to inspect and comment on individual changes.',
    ],
  },
  {
    path: "package.json",
    kind: "config", group: "Config", added: 1, removed: 0,
    lines: [
      '{',
      '  "name": "pi-workspace",',
      '  "private": true,',
      '  "type": "module"',
      '}',
    ],
  },
];

export const filename = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const parent = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
