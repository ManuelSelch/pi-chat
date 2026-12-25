import { useId, useRef, useState } from "react";
import { Group, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconCheck, IconFolder, IconGitBranch, IconSearch } from "@tabler/icons-react";

export interface LaunchChoice { value: string; label: string; detail?: string }
export interface LaunchGroup { label: string; choices: readonly LaunchChoice[] }

export function LaunchPicker({ kind, groups, current, onChoose }: {
  kind: "repositories" | "branches"; groups: readonly LaunchGroup[]; current: string; onChoose(value: string): void;
}) {
  const [query, update] = useState("");
  const [index, highlight] = useState(0);
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const words = query.trim().toLowerCase().split(/\s+/);
  const filtered = groups.map(group => ({ ...group, choices: group.choices.filter(item => words.every(word => `${item.label} ${item.detail ?? ""}`.toLowerCase().includes(word))) }));
  const choices = filtered.flatMap(group => group.choices);
  const positions = new Map(choices.map((choice, at) => [choice.value, at]));
  const Icon = kind === "repositories" ? IconFolder : IconGitBranch;
  return <Stack gap="xs">
    <TextInput autoFocus data-autofocus role="combobox" aria-label={`Search ${kind}`} aria-autocomplete="list" aria-expanded="true"
      aria-controls={id} aria-activedescendant={choices[index] ? `${id}-${index}` : undefined} value={query} placeholder={`Search ${kind}…`}
      leftSection={<IconSearch size={16}/>} onChange={event => { update(event.currentTarget.value); highlight(0); if (list.current) list.current.scrollTop = 0; }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter" && choices[index]) { event.preventDefault(); onChoose(choices[index]!.value); }
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        if (!choices.length) return;
        const next = Math.max(0, Math.min(choices.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
        highlight(next);
        list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView?.({ block: "nearest" });
      }}/>
    <div role="listbox" aria-label={`Matching ${kind}`} id={id} ref={list} className="min-h-0 h-[min(22rem,49dvh)] overflow-auto overscroll-contain">
      {!choices.length && <Text c="dimmed" size="sm" p="xs" role="status">No matches</Text>}
      {filtered.filter(group => group.choices.length).map(group => <div key={group.label} role="group" aria-label={group.label}>
        <Text size="xs" c="dimmed" px="xs" py={5}>{group.label}</Text>
        {group.choices.map(choice => {
          const at = positions.get(choice.value);
          return <UnstyledButton type="button" key={choice.value} id={`${id}-${at}`} data-index={at} role="option" tabIndex={-1}
            aria-selected={choice.value === current} onMouseDown={event => event.preventDefault()} onClick={() => onChoose(choice.value)}
            bg={at === index ? "var(--mantine-color-default-hover)" : undefined} className="w-full rounded-sm hover:bg-[var(--mantine-color-default-hover)]">
            <Group gap={8} wrap="nowrap" px="xs" py={7}><Icon size={16} className="shrink-0"/>
              <div className="min-w-0 flex-1"><Text size="sm" className="break-all">{choice.label}</Text>{choice.detail && <Text size="xs" c="dimmed" className="break-all">{choice.detail}</Text>}</div>
              {choice.value === current && <IconCheck size={16} className="shrink-0"/>}
            </Group>
          </UnstyledButton>;
        })}
      </div>)}
    </div>
  </Stack>;
}
