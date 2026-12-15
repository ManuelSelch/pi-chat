import { Text } from "@mantine/core";
import { FileExplorer, FileOrganizationControl, type FileOrganization } from "@manuelselch/pi-code-review/navigation";
import type { ChangedFile } from "../../contract.js";
import { changeTotals } from "../../domain/file-navigation.js";
import { ChangeCounts } from "./ChangeCounts.js";
import { ChangeVolume } from "./ChangeVolume.js";

interface Props {
  files:ChangedFile[]; selected:string; organization:FileOrganization;
  onSelect(path:string):void; onOrganizationChange(value:FileOrganization):void;
}
export function FileNavigation({files,selected,onSelect,organization,onOrganizationChange}:Props) {
  const byPath=new Map(files.map(file=>[file.path,file]));
  const maxVolume=Math.max(1,...files.map(file=>file.added+file.removed));
  const overall=changeTotals(files);
  const columnWidth=(value:number)=>Math.max(3,String(value).length+1)+"ch";
  const columns=columnWidth(overall.added)+" "+columnWidth(overall.removed);
  function metrics(paths:readonly {path:string}[],status?:ChangedFile["status"]) {
    const total=changeTotals(paths.map(file=>byPath.get(file.path)!));
    return <span className="inline-flex shrink-0 items-center gap-[5px]">
      {status && <Text component="span" size="10px" c={status==="A" ? "var(--pi-diff-added)" : status==="D" ? "var(--pi-diff-removed)" : "dimmed"}>{status}</Text>}
      <ChangeCounts {...total} columns={columns} className="text-[10px]!"/><ChangeVolume {...total} max={maxVolume}/>
    </span>;
  }
  return <>
    <FileOrganizationControl value={organization} onChange={onOrganizationChange}/>
    <FileExplorer files={files} organization={organization} label="Changed files" selected={selected} onSelect={onSelect}
      initiallyCollapsedKinds={["Tests","Docs","Config"]} renderTotals={metrics}
      renderSuffix={path=>metrics([{path}],byPath.get(path)!.status)}/>
  </>;
}
