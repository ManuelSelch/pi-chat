export type Counts = readonly [failures: number, calls: number];
export interface Series { label: string; color: string; buckets: Counts[] }
export const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const projects: Series[] = [
  { label: "Pi Chat", color: "#8b9baf", buckets: [[5,240],[8,250],[11,270],[4,200],[9,340],[2,50],[1,40]] },
  { label: "StudioPilot", color: "#e8a05b", buckets: [[2,18],[3,12],[2,14],[1,19],[4,23],[0,0],[0,3]] },
  { label: "Docs", color: "#7bbda4", buckets: [[0,12],[1,18],[0,15],[0,21],[0,14],[0,0],[0,0]] },
];
export const summarize = (buckets: readonly Counts[]): Counts =>
  buckets.reduce<Counts>(([failed, calls], [f, c]) => [failed + f, calls + c], [0, 0]);
export const percentage = ([failed, calls]: Counts) => calls ? failed / calls * 100 : null;
export const formatRate = (counts: Counts) => {
  const rate = percentage(counts);
  return rate === null ? "—" : `${rate.toFixed(1)}%`;
};
// Split the same sample activity into two tools so totals stay stable when grouping changes.
export const tools: Series[] = [
  { label: "bash", color: "#8b9baf", buckets: days.map((_, i) => summarize(projects.map(p => {
    const [f, c] = p.buckets[i];
    return [Math.ceil(f * .8), Math.ceil(c * .6)];
  }))) },
  { label: "read", color: "#7bbda4", buckets: days.map((_, i) => summarize(projects.map(p => {
    const [f, c] = p.buckets[i];
    return [f - Math.ceil(f * .8), c - Math.ceil(c * .6)];
  }))) },
];
