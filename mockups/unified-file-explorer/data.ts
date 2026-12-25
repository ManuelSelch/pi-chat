export type Kind = "Source" | "Tests" | "Docs" | "Config";
export type Change = "M" | "A" | "D";
export type ProjectFile = { path: string; kind: Kind; status?: Change; lines: string[]; before?: string[] };

const projectFile = (path: string, kind: Kind, content: string, status?: Change, previous?: string): ProjectFile =>
  ({ path, kind, status, lines: content.trim().split("\n"), before: previous?.trim().split("\n") });

export const files = [
  projectFile("src/app.tsx", "Source", `import { Workspace } from "./workspace";

export function App() {
  return <Workspace />;
}`),
  projectFile("src/review/file-explorer.tsx", "Source", `import { useState } from "react";
import { FileRow } from "./file-row";

export function FileExplorer({ files }: ExplorerProps) {
  const [selected, setSelected] = useState<string | null>(null);

  function open(path: string) {
    setSelected(path);
  }

  return files.map(file => (
    <FileRow
      key={file.path}
      file={file}
      selected={file.path === selected}
      onClick={() => open(file.path)}
    />
  ));
}`, "M", `  function open(path: string) {
    openPreviewTab(path);
  }`),
  projectFile("src/review/file-row.tsx", "Source", `export function FileRow({ file, selected, onClick }: RowProps) {
  return (
    <button aria-current={selected ? "true" : undefined} onClick={onClick}>
      {file.name}
    </button>
  );
}`, "A"),
  projectFile("src/review/legacy-list.tsx", "Source", `export function LegacyList({ files }: Props) {
  return files.map(file => <div key={file.path}>{file.name}</div>);
}`, "D"),
  projectFile("src/review/use-selection.ts", "Source", `import { useState } from "react";

export function useSelection() {
  return useState<string | null>(null);
}`),
  projectFile("tests/explorer.spec.ts", "Tests", `test("opens files in place", async ({ workspace }) => {
  await workspace.openFile("src/review/file-row.tsx");
  await expect(workspace.activeTab).toHaveText("Files");
});`, "M", `  await expect(workspace.activeTab).toHaveText("file-row.tsx");`),
  projectFile("docs/review.md", "Docs", `# Review a change

Open Changes to compare your working tree with the selected reference.`),
  projectFile("package.json", "Config", `{
  "name": "pi-chat",
  "private": true
}`),
  projectFile("README.md", "Docs", `# Pi Chat

A workspace for conversations, source browsing, and code review.`),
];

export const firstChange = files.find(file => file.status)!.path;
export const statusLabels = { M:"Modified", A:"Added", D:"Deleted" } as const;

export function diffLines(file: ProjectFile) {
  const mark = file.status === "D" ? "-" : "+";
  if (!file.before) return file.lines.map(text => ({ mark, text }));
  const start = file.path.endsWith(".spec.ts") ? 2 : 6;
  return [
    ...file.lines.slice(start - 2, start).map(text => ({ mark:" ", text })),
    ...file.before.map(text => ({ mark:"-", text })),
    ...file.lines.slice(start, start + file.before.length).map(text => ({ mark:"+", text })),
    ...file.lines.slice(start + file.before.length, start + file.before.length + 2).map(text => ({ mark:" ", text })),
  ];
}
