import { useState } from "react";
import { Combobox, InputBase, ScrollArea, Text, useCombobox } from "@mantine/core";
import { IconCheck, IconChevronDown, IconFolder, IconMessages, IconWorld } from "@tabler/icons-react";

const names = ["pi-chat", "pi-server", "Quick Chats", "extensions", "pi-memory-md", "workflow", "worktree", "pi-studio", "pi-sdk-typescript", "pi-sdk-swift", "repo-pulse", "CSMM-StudioPilot-WS26", "DATA A Practical Introduction to Data Science", "businessToGo", "businessToGo ERP", "notesToGo", "homelab-pulse", "K17_ASM", "new-checkout", "new-checkout"];
export const pickerProjects = Array.from({ length: 80 }, (_, i) => ({
  value: `project-${i}`,
  label: names[i % names.length],
  demoProject: ["pi-chat", "pi-server", "Quick Chats"][i % 3],
})).sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));

export function ProjectScopePicker({ value, onChange }: { value: string; onChange(value: string): void }) {
  const [search, setSearch] = useState("");
  const combobox = useCombobox({
    onDropdownOpen: () => { combobox.focusSearchInput(); },
    onDropdownClose: () => { combobox.resetSelectedOption(); setSearch(""); },
  });
  const selected = pickerProjects.find(project => project.value === value);
  const label = value === "all" ? "All projects" : value === "session" ? "Current session" : selected?.label ?? value;
  const query = search.trim().toLowerCase();
  const matches = pickerProjects.filter(project => project.label.toLowerCase().includes(query));
  const SelectedIcon = value === "all" ? IconWorld : value === "session" ? IconMessages : IconFolder;
  return <Combobox store={combobox} width={360} position="bottom-end" onOptionSubmit={next => { onChange(next); combobox.closeDropdown(); combobox.focusTarget(); }}>
    <Combobox.Target>
      <InputBase component="button" type="button" size="xs" pointer className="project-scope-trigger" aria-label="Session or project" onClick={() => combobox.toggleDropdown()} leftSection={<SelectedIcon size={14} />} rightSection={<IconChevronDown size={13} />}>
        <span className="project-scope-value">{label}</span>
      </InputBase>
    </Combobox.Target>
    <Combobox.Dropdown className="project-picker-dropdown">
      <Combobox.Search placeholder="Search projects…" aria-label="Search projects" value={search} onChange={event => { setSearch(event.currentTarget.value); combobox.resetSelectedOption(); }} />
      <Combobox.Options aria-label="Session or project">
        <div className="project-picker-pinned">
          {[{ value: "all", label: "All projects", Icon: IconWorld }, { value: "session", label: "Current session", Icon: IconMessages }].map(option => <Combobox.Option value={option.value} key={option.value} active={value === option.value}>
            <div className="project-option"><option.Icon size={15} /><span>{option.label}</span>{value === option.value && <IconCheck className="project-option-check" size={14} />}</div>
          </Combobox.Option>)}
        </div>
        <ScrollArea.Autosize mah={280} type="auto" scrollbars="y">
          {matches.length ? matches.map(project => <Combobox.Option value={project.value} key={project.value} active={value === project.value}>
            <div className="project-option"><IconFolder size={15} /><div className="project-option-text"><Text size="xs" truncate>{project.label}</Text></div>{value === project.value && <IconCheck className="project-option-check" size={14} />}</div>
          </Combobox.Option>) : <Combobox.Empty>No projects found</Combobox.Empty>}
        </ScrollArea.Autosize>
      </Combobox.Options>
    </Combobox.Dropdown>
  </Combobox>;
}
