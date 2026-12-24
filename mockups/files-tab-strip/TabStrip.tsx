import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ActionIcon, Menu, UnstyledButton } from "@mantine/core";
import { IconCheck, IconFile, IconGitCompare, IconPin, IconPlus, IconX } from "@tabler/icons-react";
import { fileName } from "./demo";
import { pluginViews, type PluginView } from "./plugin-views";

export const tabId = (key: string) => `tab-${encodeURIComponent(key)}`;
export type Tab = { key: string; label: string; panel: "changes" | "files" | PluginView; path?: string; preview?: boolean };
type Props = {
  tabs: Tab[];
  active: string;
  onSelect(key: string): void;
  onKeep(path: string): void;
  onClose(key: string): void;
  onOpenPlugin(id: PluginView): void;
  actions: ReactNode;
};

export function TabStrip({ tabs, active, onSelect, onKeep, onClose, onOpenPlugin, actions }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = scroller.current;
    const item = strip?.querySelector('[aria-selected="true"]')?.parentElement;
    if (!strip || !item) return;
    if (item.offsetLeft < strip.scrollLeft) strip.scrollLeft = item.offsetLeft;
    else if (item.offsetLeft + item.offsetWidth > strip.scrollLeft + strip.clientWidth)
      strip.scrollLeft = item.offsetLeft + item.offsetWidth - strip.clientWidth;
  }, [active, tabs.length]);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : direction ? (index + direction + tabs.length) % tabs.length : null;
    if (next === null) return;
    event.preventDefault();
    onSelect(tabs[next].key);
    document.getElementById(tabId(tabs[next].key))?.focus();
  }

  return <div className="shared-header" data-element="Shared tab strip">
    <div className="tab-scroll" ref={scroller}>
      <div className="editor-tabs" role="tablist" aria-label="Side panel views">
        {tabs.map((tab, index) => {
          const selected = tab.key === active;
          const path = tab.path;
          const label = path ? `${path}${tab.preview ? " (preview)" : ""}` : tab.label;
          const plugin = pluginViews.find(view => view.id === tab.panel);
          const Icon = plugin?.Icon ?? (tab.key === "changes" ? IconGitCompare : IconFile);
          return <div key={tab.preview ? "preview" : tab.key} className="editor-tab" role="presentation" data-kind={tab.preview ? "preview" : path ? "kept" : plugin ? "plugin" : "panel"} data-active={selected}>
            <UnstyledButton id={tabId(tab.key)} role="tab" className="tab-select" aria-selected={selected}
              aria-controls={`view-${tab.panel}`} aria-label={label} tabIndex={selected ? 0 : -1}
              onClick={() => onSelect(tab.key)} onKeyDown={event => navigate(event, index)}
              onDoubleClick={path && tab.preview ? () => onKeep(path) : undefined}>
              <Icon size={15} />
              <span>{path ? fileName(path) : tab.label}</span>
            </UnstyledButton>
            {(path || plugin) && <div className="tab-actions" role="presentation">
              {path && tab.preview && <ActionIcon size={22} variant="subtle" color="gray" aria-label={`Keep ${fileName(path)} open`} onClick={() => onKeep(path)}><IconPin size={13} /></ActionIcon>}
              <ActionIcon size={22} variant="subtle" color="gray" aria-label={`Close ${path ? fileName(path) : tab.label}`} onClick={() => onClose(tab.key)}><IconX size={13} /></ActionIcon>
            </div>}
          </div>;
        })}
      </div>
    </div>
    <div className="tab-launcher">
      <Menu position="bottom-end" shadow="md" width={164} classNames={{ dropdown: "tab-launcher-menu" }}>
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" aria-label="Open plugin tab" data-element="Plugin tab launcher"><IconPlus size={17} /></ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          {pluginViews.map(({ id, label, Icon }) => {
            const open = tabs.some(tab => tab.key === id);
            return <Menu.Item key={id} leftSection={<Icon size={15} />}
              rightSection={open ? <IconCheck size={14} className="open-plugin-indicator" /> : undefined}
              aria-label={open ? `${label} (already open)` : label} onClick={() => onOpenPlugin(id)}>{label}</Menu.Item>;
          })}
        </Menu.Dropdown>
      </Menu>
    </div>
    {actions && <div className="shared-actions" role="group" aria-label="View actions">{actions}</div>}
  </div>;
}
