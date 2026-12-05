import { SegmentedControl, VisuallyHidden } from "@mantine/core";
import { IconFolder, IconLayoutList } from "@tabler/icons-react";

export type FileOrganization="folders"|"categories";
export function FileOrganizationControl({value,onChange}:{value:FileOrganization;onChange(value:FileOrganization):void}) {
  return <div className="shrink-0 p-1.5"><SegmentedControl fullWidth size="xs" value={value}
    aria-label="File organization" onChange={value=>onChange(value as FileOrganization)}
    data={[
      {value:"folders",label:<span className="flex items-center justify-center"><IconFolder size={16} aria-hidden/><VisuallyHidden>Folders</VisuallyHidden></span>},
      {value:"categories",label:<span className="flex items-center justify-center"><IconLayoutList size={16} aria-hidden/><VisuallyHidden>Categories</VisuallyHidden></span>},
    ]}/></div>;
}
