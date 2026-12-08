import { useState } from "react";
import { Combobox, InputBase, ScrollArea, useCombobox } from "@mantine/core";
import { IconCheck, IconChevronDown, IconFolder, IconMessages, IconWorld } from "@tabler/icons-react";

export interface ProjectScopePickerProps {
  value: string;
  projects: { key: string; label: string }[];
  hasSession: boolean;
  onChange(value: string): void;
}
export function ProjectScopePicker({ value, projects, hasSession, onChange }: ProjectScopePickerProps) {
  const [search, setSearch] = useState("");
  const combobox = useCombobox({
    onDropdownOpen: () => { combobox.focusSearchInput(); },
    onDropdownClose: source => {
      combobox.resetSelectedOption();
      setSearch("");
      if (source === "keyboard") combobox.focusTarget();
    },
  });
  const selected = projects.find(project => `project:${project.key}` === value);
  const label = value === "all" ? "All projects" : value === "current" ? "Current session" : selected?.label ?? "Project";
  const query = search.trim().toLocaleLowerCase();
  const matches = projects.filter(project => project.label.toLocaleLowerCase().includes(query));
  const SelectedIcon = value === "all" ? IconWorld : value === "current" ? IconMessages : IconFolder;
  return <Combobox store={combobox} width={360} position="bottom-end" onOptionSubmit={next => {
    onChange(next);
    combobox.closeDropdown();
    combobox.focusTarget();
  }}>
    <Combobox.Target targetType="button" withExpandedAttribute>
      <InputBase component="button" type="button" size="xs" pointer className="w-full min-[480px]:w-55" aria-label="Session or project" onClick={() => combobox.toggleDropdown()} leftSection={<SelectedIcon size={14} />} rightSection={<IconChevronDown size={13} />}>
        <span className="block truncate text-left">{label}</span>
      </InputBase>
    </Combobox.Target>
    <Combobox.Dropdown className="max-w-[calc(100vw-24px)]">
      <Combobox.Search placeholder="Search projects…" aria-label="Search projects" value={search} onChange={event => {
        setSearch(event.currentTarget.value);
        combobox.resetSelectedOption();
      }} />
      <Combobox.Options aria-label="Session or project">
        <div className="mb-1 border-b border-(--mantine-color-default-border) py-1">
          {[{ value: "all", label: "All projects", Icon: IconWorld }, { value: "current", label: "Current session", Icon: IconMessages }].map(option => {
            const disabled = option.value === "current" && !hasSession;
            return <Combobox.Option key={option.value} value={option.value} active={value === option.value} disabled={disabled} aria-disabled={disabled}>
              <div className="flex min-h-7 items-center gap-2 text-xs">
                <option.Icon size={15} className="shrink-0 text-(--mantine-color-dimmed)" /><span>{option.label}</span>
                {value === option.value && <IconCheck size={14} className="ml-auto shrink-0" />}
              </div>
            </Combobox.Option>;
          })}
        </div>
        <ScrollArea.Autosize role="region" aria-label="Projects" mah={280} type="auto" scrollbars="y">
          {matches.length ? matches.map(project => <Combobox.Option key={project.key} value={`project:${project.key}`} active={value === `project:${project.key}`}>
            <div className="flex min-h-7 items-center gap-2 text-xs">
              <IconFolder size={15} className="shrink-0 text-(--mantine-color-dimmed)" /><span className="min-w-0 flex-1 truncate">{project.label}</span>
              {value === `project:${project.key}` && <IconCheck size={14} className="ml-auto shrink-0" />}
            </div>
          </Combobox.Option>) : <Combobox.Empty>No projects found</Combobox.Empty>}
        </ScrollArea.Autosize>
      </Combobox.Options>
    </Combobox.Dropdown>
  </Combobox>;
}
