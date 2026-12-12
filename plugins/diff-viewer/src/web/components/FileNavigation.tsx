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
  function totals(paths:readonly {path:string}[]) {
    const total=changeTotals(paths.map(file=>byPath.get(file.path)!));
    return <><ChangeCounts {...total} className="w-[76px] text-[10px]"/><ChangeVolume {...total} max={maxVolume}/></>;
  }
  return <>
    <FileOrganizationControl value={organization} onChange={onOrganizationChange}/>
    <FileExplorer files={files} organization={organization} label="Changed files" selected={selected} onSelect={onSelect}
      initiallyCollapsedKinds={["Tests","Docs","Config"]} renderTotals={totals}
      renderSuffix={path=><><Text component="span" size="10px" c={byPath.get(path)!.status==="A" ? "var(--pi-diff-added)" : byPath.get(path)!.status==="D" ? "var(--pi-diff-removed)" : "dimmed"}>{byPath.get(path)!.status}</Text>{totals([{path}])}</>}/>
  </>;
}
