import { SegmentedControl, VisuallyHidden } from "@mantine/core";
import type { ReactNode } from "react";

export interface MarkdownViewOption<T extends string> { value: T; label: string; icon?: ReactNode }

/**
 * Shared switch between a source/diff surface and the rendered Markdown document.
 * Viewers own the mode names and state; the control keeps labelling, sizing and
 * icon-only accessible names consistent. An option's label stays the accessible
 * name even when only its icon is visible.
 */
export function MarkdownViewControl<T extends string>({ value, onChange, data, label }: {
  value: T; onChange(value: T): void; data: MarkdownViewOption<T>[]; label: string;
}) {
  return <SegmentedControl aria-label={label} size="xs" bg="transparent" withItemsBorders={false}
    classNames={{label:"data-active:text-(--mantine-color-anchor)!"}}
    styles={{indicator:{background:"var(--mantine-color-default-hover)",boxShadow:"none"}}}
    value={value} onChange={next => onChange(next as T)}
    data={data.map(option => ({
      value: option.value,
      label: option.icon
        ? <>{option.icon}<VisuallyHidden>{option.label}</VisuallyHidden></>
        : option.label,
    }))}/>;
}
