import { SegmentedControl } from "@mantine/core";

export interface MarkdownViewOption<T extends string> { value: T; label: string }

/**
 * Shared switch between a source/diff surface and the rendered Markdown document.
 * Viewers own the mode names and state; the control only keeps labelling and sizing consistent.
 */
export function MarkdownViewControl<T extends string>({ value, onChange, data, label }: {
  value: T; onChange(value: T): void; data: MarkdownViewOption<T>[]; label: string;
}) {
  return <SegmentedControl aria-label={label} size="xs" value={value} data={data} onChange={next => onChange(next as T)} />;
}
