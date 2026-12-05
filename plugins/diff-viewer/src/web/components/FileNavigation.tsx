import { Text } from "@mantine/core";
import { FileExplorer, FileOrganizationControl, type FileOrganization } from "@manuelselch/pi-code-review/navigation";
import type { ChangedFile } from "../../contract.js";

interface Props {
  files:ChangedFile[]; selected:string; organization:FileOrganization;
  onSelect(path:string):void; onOrganizationChange(value:FileOrganization):void;
}
export function FileNavigation({files,selected,onSelect,organization,onOrganizationChange}:Props) {
  const statuses=new Map(files.map(file=>[file.path,file.status]));
  return <>
    <FileOrganizationControl value={organization} onChange={onOrganizationChange}/>
    <FileExplorer files={files} organization={organization} label="Changed files" selected={selected} onSelect={onSelect}
      renderSuffix={path=><Text component="span" size="10px" c={statuses.get(path)==="A" ? "var(--pi-diff-added)" : statuses.get(path)==="D" ? "var(--pi-diff-removed)" : "dimmed"}>{statuses.get(path)}</Text>}/>
  </>;
}
