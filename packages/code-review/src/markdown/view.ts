/**
 * Lightweight Markdown view helpers without the renderer.
 * Consumers that keep the renderer lazy import this path to avoid bundling it eagerly.
 */
export { MarkdownViewControl, type MarkdownViewOption } from "./MarkdownViewControl.js";

/** Supported document formats; MDX requires executable components and is not Markdown. */
export function isMarkdownPath(path: string): boolean {
  return /\.(md|markdown)$/i.test(path);
}
