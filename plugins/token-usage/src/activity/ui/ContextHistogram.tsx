import { useState } from "react";
import type { ActivityContext } from "../contract.js";
import { formatCost, formatCount } from "../../web/lib/format.js";

type Distribution = Extract<ActivityContext, { kind: "distribution" }>;
const colors = ["#739fec", "#62b9a2", "#ba95dc", "#e2af6d", "#d985a2", "#777d8e"] as const;

export function ContextHistogram({ distribution }: { distribution: Distribution }) {
  const { bands, groups } = distribution;
  const [selected, setSelected] = useState<number | null>(null);
  const band = selected === null ? null : bands[selected];
  const count = band?.count ?? distribution.sampled;
  const cost = band ? band.medianCost : distribution.medianCost;
  const max = bands.reduce((largest, entry) => Math.max(largest, entry.count), 1);
  return <>
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-medium tracking-wide uppercase">Peak context per session</h3>
        <span className="text-[10px] text-(--mantine-color-dimmed) uppercase">Sessions</span>
      </div>
      <div role="group" aria-label="Sessions by peak context size" className="grid grid-cols-5 gap-[clamp(4px,2vw,22px)] pt-5 pb-5">
        {bands.map((entry, i) => {
          const breakdown = entry.counts.flatMap((amount, j) => amount ? [`${groups[j]}: ${formatCount(amount)}`] : []).join(", ");
          return <button key={entry.label} type="button" aria-pressed={i === selected} onClick={() => setSelected(i === selected ? null : i)}
            aria-label={`${entry.label} tokens, ${formatCount(entry.count)} sessions${breakdown ? `; ${breakdown}` : ""}`}
            className="group relative flex h-36 cursor-pointer items-end justify-center border-b border-(--mantine-color-default-border) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--mantine-color-blue-5) aria-pressed:border-(--mantine-color-blue-5)">
            <span className="relative w-[72%] max-w-[84px] rounded-t-sm bg-(--mantine-color-blue-5) group-hover:brightness-110 group-aria-pressed:ring-1 group-aria-pressed:ring-(--mantine-color-blue-5)"
              style={{ height: `${entry.count / max * 100}%` }}>
              <span className="absolute inset-x-0 bottom-full mb-1 text-[11px] tabular-nums">{formatCount(entry.count)}</span>
              <span aria-hidden="true" className="absolute inset-0 flex flex-col-reverse overflow-hidden rounded-t-sm">
                {entry.counts.map((amount, j) => amount > 0 && <span key={j} style={{ backgroundColor: colors[j], flex: amount }} />)}
              </span>
            </span>
            <span className="absolute -bottom-5 whitespace-nowrap text-[10px] text-(--mantine-color-dimmed) group-aria-pressed:font-semibold">{entry.label}</span>
          </button>;
        })}
      </div>
      {groups.length > 0 && <ul aria-label="Projects by sampled session count" className="flex flex-wrap gap-x-3.5 gap-y-1 text-[11px] text-(--mantine-color-dimmed)">
        {groups.map((label, i) => <li key={i} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-xs" style={{ backgroundColor: colors[i] }} />{label}</li>)}
      </ul>}
      <p className="text-[11px] text-(--mantine-color-dimmed)">Tokens in the largest recorded model input for each session</p>
    </section>
    <div role="status" aria-label="Context cost" className="flex items-center justify-between gap-3 rounded-md border border-(--mantine-color-default-border) px-3 py-2">
      <div><h3 className="text-[11px] font-medium tracking-wide uppercase">{band ? `${band.label} tokens` : "All context sizes"}</h3>
        <p className="text-[11px] text-(--mantine-color-dimmed)">{formatCount(count)} {count === 1 ? "session" : "sessions"}</p></div>
      <div className="text-right"><strong className="text-[17px] tabular-nums">{cost === null ? "—" : formatCost(cost)}</strong>
        <p className="text-[11px] text-(--mantine-color-dimmed)">Median recorded session cost</p></div>
    </div>
  </>;
}
