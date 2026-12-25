const home = "/home/dev";
export const projects = home + "/projects";

const projectLeaves = [
  "analytics", "archive", "assets", "cli", "config", "deploy", "examples", "experiments",
  "infra", "integrations", "notes", "playground", "sandbox", "scripts", "services",
  "shared", "templates", "tooling", "web",
];
const projectFolders = [".pi", "api", "design-system", "pi-chat", ...projectLeaves].sort();

const tree: Record<string, string[]> = {
  ...Object.fromEntries(projectLeaves.map(name => [projects + "/" + name, []])),
  "/": ["home", "srv"],
  "/home": ["dev"],
  "/srv": [],
  [home]: [".config", "projects", "scratch"],
  [home + "/.config"]: [],
  [home + "/scratch"]: [],
  [projects]: projectFolders,
  [projects + "/.pi"]: [],
  [projects + "/api"]: ["src", "tests"],
  [projects + "/api/src"]: [],
  [projects + "/api/tests"]: [],
  [projects + "/design-system"]: [],
  [projects + "/pi-chat"]: ["docs", "packages", "plugins"],
  [projects + "/pi-chat/docs"]: [],
  [projects + "/pi-chat/packages"]: [],
  [projects + "/pi-chat/plugins"]: [],
};

export function resolveFolder(raw: string, from: string) {
  const value = raw.trim().replace(/^~(?=\/|$)/, home);
  const parts: string[] = [];
  for (const part of (value.startsWith("/") ? value : from + "/" + value).split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return "/" + parts.join("/");
}

export function getFolders(path: string) {
  return Object.hasOwn(tree, path) ? tree[path] : undefined;
}

export function getBreadcrumbs(path: string) {
  let prefix = "";
  return [{ name: "/", path: "/" }, ...path.split("/").filter(Boolean).map(name => {
    prefix += "/" + name;
    return { name, path: prefix };
  })];
}
