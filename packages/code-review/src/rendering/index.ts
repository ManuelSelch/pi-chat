export { diffCSS, diffTheme } from "./theme.js";
import { diffTheme } from "./theme.js";

export const poolOptions = {
  workerFactory:()=>new Worker(new URL("./highlight.worker.js",import.meta.url),{type:"module"}),
  poolSize:2, mainThreadMaxCharacters:0, workerInitializationTimeout:2000, totalASTLRUCacheSize:32,
};
export const highlighterOptions = {theme:diffTheme};
