import type { KaneoGroup, KaneoStatusOption } from "../../contract.js";

const transitions = [
  ["Todo", "In progress"],
  ["In progress", "In review"],
  ["In review", "Done"],
] as const;

export function nextStatuses(statuses: KaneoStatusOption[]): Partial<Record<KaneoGroup, KaneoStatusOption>> {
  const available: Partial<Record<KaneoGroup, KaneoStatusOption>> = {};
  for (const [from, to] of transitions) {
    const matches = statuses.filter(option => option.status === to);
    // Prefer the project's explicit Done column over other final columns.
    const next = matches.length === 1 ? matches[0] : to === "Done" ? matches.find(option => option.statusId === "done") : undefined;
    if (next) available[from] = next;
  }
  return available;
}
