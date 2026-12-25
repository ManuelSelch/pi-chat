export type Kind = "Source" | "Tests" | "Mockups" | "Docs" | "Config";
export type Entry = { path: string; kind: Kind; added: number; removed: number; status: "A" | "M" | "D" };
export type Branch = { name: string; path: string; folders: Branch[]; files: Entry[] };
export const kinds: Kind[] = ["Source", "Tests", "Mockups", "Docs", "Config"];
export const initialPath = "src/web/navigation/file-browser.tsx";

function entry(path: string, kind: Kind, added: number, removed: number): Entry {
  return { path, kind, added, removed, status: !removed ? "A" : !added ? "D" : "M" };
}

export const sample: Entry[] = [
  entry("src/web/navigation/explorer-toolbar.tsx", "Source", 14, 6),
  entry(initialPath, "Source", 28, 12),
  entry("src/web/navigation/legacy-file-browser.tsx", "Source", 0, 27),
  entry("src/web/navigation/navigation-section-label.tsx", "Source", 8, 0),
  entry("src/web/navigation/tree-row.tsx", "Source", 9, 3),
  entry("src/web/review/change-counts.tsx", "Source", 13, 5),
  entry("src/web/review/change-volume.tsx", "Source", 6, 2),
  entry("src/web/theme/tokens.ts", "Source", 4, 1),
  entry("tests/navigation/file-browser.dom.test.tsx", "Tests", 31, 4),
  entry("tests/navigation/keyboard-resize.spec.ts", "Tests", 44, 0),
  entry("mockups/mockup-category/main.tsx", "Mockups", 18, 3),
  entry("mockups/mockup-category/DESIGN.md", "Mockups", 5, 0),
  entry("packages/ui/mockups/checkout/package.json", "Mockups", 8, 1),
  entry("docs/review/navigation.md", "Docs", 12, 4),
  entry("README.md", "Docs", 3, 2),
  entry("vite.config.ts", "Config", 2, 1),
];

export const overflow = Array.from({ length: 44 }, (_, i) =>
  entry(`src/web/zz-integration/${["adapters", "models", "widgets", "workspace"][i % 4]}/${["browser", "file", "layout", "project", "session", "source", "tree"][i % 7]}-adapter-${String(i + 1).padStart(2, "0")}.ts`, "Source", i % 21 + 1, i % 8),
);

export function buildTree(files: Entry[]): Branch {
  const root: Branch = { name: "", path: "", folders: [], files: [] };
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    let branch = root;
    const names = file.path.split("/").slice(0, -1);
    for (const name of names) {
      const match = branch.folders.find(folder => folder.name === name);
      if (match) branch = match;
      else {
        const child: Branch = { name, path: branch.path ? `${branch.path}/${name}` : name, folders: [], files: [] };
        branch.folders.push(child);
        branch = child;
      }
    }
    branch.files.push(file);
  }
  return root;
}

export function collapsePath(folder: Branch): Branch {
  if (folder.files.length || folder.folders.length !== 1) return folder;
  const child = collapsePath(folder.folders[0]!);
  return { ...child, name: `${folder.name}/${child.name}` };
}

export function descendants(folder: Branch): Entry[] {
  return [...folder.files, ...folder.folders.flatMap(descendants)];
}
