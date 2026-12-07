import { IconEye, IconGitCompare } from "@tabler/icons-react";
import { MarkdownViewControl, type MarkdownViewOption } from "@manuelselch/pi-code-review/markdown/view";

export type MarkdownMode = "diff" | "preview";
export const markdownModeOptions: MarkdownViewOption<MarkdownMode>[] = [
  { value: "diff", label: "Diff", icon: <IconGitCompare size={15}/> },
  { value: "preview", label: "Preview", icon: <IconEye size={15}/> },
];

export function MarkdownModeControl({ mode, onChange }: { mode: MarkdownMode; onChange(value: MarkdownMode): void }) {
  return <MarkdownViewControl label="Markdown view" value={mode} data={markdownModeOptions} onChange={onChange}/>;
}
