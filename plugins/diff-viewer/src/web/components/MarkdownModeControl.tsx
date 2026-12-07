import { MarkdownViewControl, type MarkdownViewOption } from "@manuelselch/pi-code-review/markdown/view";

export type MarkdownMode = "diff" | "preview";
export const markdownModeOptions: MarkdownViewOption<MarkdownMode>[] = [{ value: "diff", label: "Diff" }, { value: "preview", label: "Preview" }];

export function MarkdownModeControl({ mode, onChange }: { mode: MarkdownMode; onChange(value: MarkdownMode): void }) {
  return <MarkdownViewControl label="Markdown view" value={mode} data={markdownModeOptions} onChange={onChange}/>;
}
