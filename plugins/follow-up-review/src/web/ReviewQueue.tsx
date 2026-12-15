import { useState } from "react";
import { ActionIcon, Badge, Box, Button, CopyButton, Group, Paper, Stack, Text, UnstyledButton } from "@mantine/core";
import { IconChevronRight, IconCopy, IconFileText } from "@tabler/icons-react";
import { sections, type Card } from "../contract.js";

const labels = ["Gap", "New request", "Unclear"] as const;
type Label = typeof labels[number];
const headings = { expected: "Expected", observed: "Observed", coverage: "What the checks missed", prevention: "Smallest useful prevention" };

function fallback(card: Card) {
  return card.evidence.find(row => row.kind === "User feedback")?.quote.slice(0, 100) ?? "Follow-up";
}
function title(card: Card) { return card.explanation?.title ?? fallback(card); }

function Excerpt({ row, position }: { row: Card["evidence"][number]; position: number }) {
  return <Paper p="xs" withBorder>
    <Group justify="space-between" gap="xs" wrap="nowrap">
      <Text size="xs" fw={600}>{position}. {row.kind}</Text>
      <CopyButton value={row.source}>
        {({ copy, copied }) => <ActionIcon size="sm" variant="subtle" color="gray" aria-label={copied ? "Source location copied" : "Copy source location"}
          onClick={copy}><IconCopy size={14} /></ActionIcon>}
      </CopyButton>
    </Group>
    <Text size="xs" style={{ overflowWrap: "anywhere" }}>{row.quote}</Text>
    <Text size="xs" c="dimmed" truncate>{row.source.split("/").at(-1)}</Text>
  </Paper>;
}

function Explanation({ card, mark, onMark }: { card: Card; mark?: Label; onMark: (label: Label) => void }) {
  const [open, setOpen] = useState<"all" | { section: string; ref: number } | null>(null);
  const { explanation } = card;
  return <Paper component="article" p="sm" withBorder>
    <Stack gap="xs">
      <Group justify="space-between" wrap="nowrap" align="start">
        <Text component="h2" size="md" fw={650} style={{ overflowWrap: "anywhere" }}>{title(card)}</Text>
        <ActionIcon aria-label="Open evidence" aria-expanded={open !== null} variant="subtle" color="gray"
          onClick={() => setOpen(open === "all" ? null : "all")}><IconFileText size={17} /></ActionIcon>
      </Group>
      {explanation ? sections.map(section => {
        const row = explanation[section];
        const shown = open && open !== "all" && open.section === section ? open.ref : null;
        const source = shown !== null ? card.evidence[shown - 1] : undefined;
        return <Box key={section}>
          <Group gap={6}><Text size="xs" fw={650}>{headings[section]}</Text>
            {row.inferred && <Badge size="xs" color="gray" variant="light">Inference</Badge>}</Group>
          <Text size="sm" style={{ overflowWrap: "anywhere" }}>{row.text} {row.sources.filter(ref => card.evidence[ref - 1]).map(ref =>
            <Button component="button" type="button" key={ref} size="compact-xs" variant="subtle" px={4}
              aria-label={`Open source ${ref}: ${card.evidence[ref - 1]?.kind}`} aria-expanded={shown === ref || open === "all"}
              onClick={() => setOpen(shown === ref ? null : { section, ref })}>{ref}</Button>)}</Text>
          {source && shown !== null && <Excerpt row={source} position={shown} />}
        </Box>;
      }) : <Text size="sm" c="dimmed" role="status">Jev ranked this reply, but its explanation couldn’t be generated.</Text>}
      {open === "all" && card.evidence.map((row, index) => <Excerpt key={index} row={row} position={index + 1} />)}
      {explanation && <Group gap={6}>
        <Text c="dimmed" size="xs">Mark as</Text>
        {labels.map(label => <Button key={label} size="compact-sm" variant={label === mark ? "light" : "default"}
          aria-pressed={mark === label} onClick={() => onMark(label)}>{label}</Button>)}
      </Group>}
    </Stack>
  </Paper>;
}

export function ReviewQueue({ cards }: { cards: Card[] }) {
  const [selected, setSelected] = useState(0);
  const [marks, setMarks] = useState<Partial<Record<string, Label>>>({});
  const current = cards[selected] ?? cards[0];
  if (!current) return null;
  return <Stack gap="sm">
    <Explanation key={current.id} card={current} mark={marks[current.id]}
      onMark={label => setMarks(existing => ({ ...existing, [current.id]: label }))} />
    <Group justify="space-between">
      <Text size="xs" fw={650}>Queue</Text>
      <Text aria-live="polite" size="xs" c="dimmed">{Object.keys(marks).length} of {cards.length} reviewed</Text>
    </Group>
    <Stack gap={4}>
      {cards.map((card, index) => <UnstyledButton key={card.id} px="xs" py={6}
        aria-current={current.id === card.id ? "true" : undefined} onClick={() => setSelected(index)}
        bg={current.id === card.id ? "var(--mantine-color-default-hover)" : undefined}>
        <Group wrap="nowrap" gap={6}>
          <Text size="xs" c="dimmed">{index + 1}</Text>
          <Text size="xs" style={{ flex: 1, overflowWrap: "anywhere" }}>{title(card)}</Text>
          {marks[card.id] && <Badge size="xs" color="gray" variant="light">{marks[card.id]}</Badge>}
          <IconChevronRight size={14} aria-hidden />
        </Group>
      </UnstyledButton>)}
    </Stack>
  </Stack>;
}
