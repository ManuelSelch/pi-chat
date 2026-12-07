import { SegmentedControl } from "@mantine/core";

export function MarkdownModeControl({mode,onChange}:{mode:"diff"|"preview";onChange(value:"diff"|"preview"):void}) {
  return <SegmentedControl aria-label="Rendering mode" size="xs" value={mode} onChange={value=>onChange(value as "diff"|"preview")} data={[{value:"diff",label:"Diff"},{value:"preview",label:"Preview"}]}/>;
}
