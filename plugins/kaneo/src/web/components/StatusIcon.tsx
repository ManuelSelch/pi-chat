import { IconCheck, IconCircle, IconCircleCheck, IconCircleDashed, IconCircleHalf2 } from "@tabler/icons-react";
import type { KaneoGroup } from "../../contract.js";

const icons = {
  Todo: IconCircle,
  "In progress": IconCircleHalf2,
  "In review": IconCheck,
  Backlog: IconCircleDashed,
  Done: IconCircleCheck,
};

const colors: Partial<Record<KaneoGroup, string>> = {
  "In progress": "var(--mantine-color-yellow-6)",
  "In review": "var(--mantine-color-violet-5)",
  Done: "var(--mantine-color-green-5)",
};

export function StatusIcon({ status }: { status: KaneoGroup }) {
  const Icon = icons[status];
  return <Icon size={15} color={colors[status] ?? "var(--mantine-color-dimmed)"} aria-hidden="true"/>;
}
