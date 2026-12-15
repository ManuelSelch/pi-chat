/** Shared file scale makes hotspots comparable; folder totals saturate proportionally. */
export function ChangeVolume({added,removed,max}:{added:number;removed:number;max:number}) {
  const total=added+removed;
  const width=Math.min(1,total/Math.max(1,max))*100;
  const additionWidth=total ? width*added/total : 0;
  return <span aria-hidden="true" data-change-volume className="inline-flex h-[3px] w-[42px] shrink-0 overflow-hidden rounded-xs bg-(--mantine-color-default-border) @max-[1100px]/file-browser:hidden">
    <span className="h-full shrink-0 bg-(--pi-diff-added) opacity-80" style={{width:additionWidth+"%"}}/>
    <span className="h-full shrink-0 bg-(--pi-diff-removed) opacity-80" style={{width:(width-additionWidth)+"%"}}/>
  </span>;
}
