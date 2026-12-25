export type FileKind = "Source" | "Tests" | "Mockups" | "Docs" | "Config";

export function fileKind(path:string):FileKind {
  const lower = path.toLowerCase();
  const name = lower.split("/").at(-1)!;
  if (/(^|\/)mockups\//.test(lower)) return "Mockups";
  if (/(^|\/)(__tests__|__test__|tests?|testing|e2e|specs?)(\/|$)/.test(lower) || /[.-](test|spec)\.[^.]+$/.test(name)) return "Tests";
  if (/(^|\/)(docs?|documentation)(\/|$)/.test(lower) || /\.(md|mdx|rst|adoc)$/.test(name) || /^(readme|changelog|license|contributing)(\.|$)/.test(name)) return "Docs";
  if (/(^|\/)(\.github|\.gitlab|config)(\/|$)/.test(lower) || /(^|[.-])config([.-]|$)/.test(name) || /^(tsconfig|jsconfig)(\.|$)/.test(name) || /\.(json|jsonc|ya?ml|toml|ini|lock)$/.test(name) || /^(\.[^.]+|\.env.*|dockerfile.*|makefile|yarn\.lock|bun\.lockb)$/.test(name)) return "Config";
  return "Source";
}
