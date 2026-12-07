export { MarkdownPreview, type MarkdownPreviewProps } from "./MarkdownPreview.js";

/** Supported document formats; MDX requires executable components and is not Markdown. */
export function isMarkdownPath(path: string): boolean {
  return /\.(md|markdown)$/i.test(path);
}
