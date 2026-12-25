import { FileExplorer, FileOrganizationControl, type FileOrganization } from "@manuelselch/pi-code-review/navigation";
import type { ChangedFile } from "../../contract.js";

const statusNames={A:"Added",D:"Deleted",M:"Modified",R:"Renamed",T:"Type changed"} satisfies Record<ChangedFile["status"],string>;

interface Props {
  files:ChangedFile[]; selected:string; organization:FileOrganization;
  onSelect(path:string):void; onOrganizationChange(value:FileOrganization):void;
}
export function FileNavigation({files,selected,onSelect,organization,onOrganizationChange}:Props) {
  const statuses=new Map(files.map(file=>[file.path,file.status]));
  return <>
    <FileOrganizationControl value={organization} onChange={onOrganizationChange}/>
    <FileExplorer files={files} organization={organization} label="Changed files" selected={selected} onSelect={onSelect}
      describeFile={path=>{
        const status=statuses.get(path);
        return status ? statusNames[status] : undefined;
      }}
      renderSuffix={path=>{
        const status=statuses.get(path);
        const color=status==="A" ? "text-(--pi-diff-added)" : status==="D" ? "text-(--pi-diff-removed)" : "text-(--mantine-color-dimmed)";
        return <span aria-hidden className={"w-3.5 shrink-0 text-center font-mono text-[11px] "+color}>{status}</span>;
      }}/>
  </>;
}
