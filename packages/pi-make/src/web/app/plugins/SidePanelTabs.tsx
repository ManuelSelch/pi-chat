import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ActionIcon, Menu, UnstyledButton } from "@mantine/core";
import { IconCheck, IconPin, IconPlus, IconX } from "@tabler/icons-react";

interface PanelTab {
  key: string;
  label: string;
  path?: string;
  preview?: boolean;
  manualActivation?: boolean;
  indicator?: { tone: "neutral" | "busy" | "success" | "error"; label: string };
  icon: ReactNode;
  select(): void;
  close?(): void;
  keep?(): void;
}
interface LauncherItem { key: string; label: string; icon: ReactNode; open: boolean; select(): void }

const reveal = (list: HTMLElement) => {
  const active = list.querySelector('[aria-selected="true"]')?.parentElement;
  if (!active) return;
  const bounds = list.getBoundingClientRect();
  const tab = active.getBoundingClientRect();
  if (tab.left < bounds.left) list.scrollLeft += tab.left - bounds.left;
  else if (tab.right > bounds.right) list.scrollLeft += tab.right - bounds.right;
};

export function SidePanelTabs({ id, tabs, active, launcher, leading, children }: {
  id: string; tabs: readonly PanelTab[]; active: string | null; launcher: readonly LauncherItem[]; leading: ReactNode; children: ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { if (listRef.current) reveal(listRef.current); }, [active, tabs.length]);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => reveal(list));
    observer.observe(list);
    return () => observer.disconnect();
  }, []);
  const tabId = (key: string) => panelTabId(id, key);
  const focusActive = () => requestAnimationFrame(() => {
    const selected = listRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    (selected ?? launcherRef.current)?.focus({ preventScroll: true });
  });
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : step ? (index + step + tabs.length) % tabs.length : null;
    const tab = next === null ? undefined : tabs[next];
    if (!tab) return;
    event.preventDefault();
    if (!tab.manualActivation) tab.select();
    document.getElementById(tabId(tab.key))?.focus();
  }
  return <div className="flex min-h-9 min-w-0 shrink-0 items-stretch border-b border-(--mantine-color-default-border)">
    {leading}
    <div ref={listRef} role="tablist" aria-label="Panel views" className="flex min-w-0 flex-1 items-stretch overflow-x-auto scrollbar-none">
      {tabs.map((tab, index) => {
        const selected = active === tab.key;
        return <div key={tab.key} role="presentation" data-active={selected} data-preview={tab.preview || undefined}
          className="flex shrink-0 items-center border-r border-(--mantine-color-default-border) text-(--mantine-color-dimmed) hover:bg-(--mantine-color-default-hover) data-[active=true]:bg-(--mantine-color-body) data-[active=true]:text-(--mantine-color-text) data-[active=true]:shadow-[inset_0_2px_var(--mantine-color-anchor)]">
          <UnstyledButton id={tabId(tab.key)} role="tab" type="button" aria-controls={`${id}-content`} aria-selected={selected}
            aria-label={tab.path ? `${tab.path}${tab.preview ? " (preview)" : ""}` : tab.label}
            aria-describedby={tab.indicator ? `${tabId(tab.key)}-status` : undefined}
            tabIndex={selected || active === null && index === 0 ? 0 : -1}
            onClick={tab.select} onKeyDown={event => navigate(event, index)} onDoubleClick={tab.keep}
            className="flex h-9 items-center gap-1.5 px-2.5! focus-visible:-outline-offset-2!">
            <span aria-hidden="true" className="pointer-events-none flex shrink-0 items-center">{tab.icon}</span>
            <span className={`max-w-36 truncate text-xs${tab.preview ? " italic" : ""}`}>{tab.label}</span>
            {tab.indicator && <span aria-hidden="true" data-tone={tab.indicator.tone} className="size-1.5 shrink-0 rounded-full bg-(--mantine-color-dimmed) data-[tone=busy]:bg-(--mantine-color-yellow-6) data-[tone=success]:bg-(--mantine-color-green-6) data-[tone=error]:bg-(--mantine-color-red-6)" />}
          </UnstyledButton>
          {tab.indicator && <span className="sr-only" id={`${tabId(tab.key)}-status`}>{tab.indicator.label}</span>}
          {tab.close && <span className="mr-1 flex shrink-0 items-center">
            {tab.keep && <ActionIcon size={22} variant="subtle" color="gray" aria-label={`Keep ${tab.path ?? tab.label} open`} onClick={() => { tab.keep?.(); focusActive(); }}><IconPin size={13} /></ActionIcon>}
            <ActionIcon size={22} variant="subtle" color="gray" aria-label={`Close ${tab.path ?? tab.label}`} onClick={() => { tab.close?.(); focusActive(); }}><IconX size={13} /></ActionIcon>
          </span>}
        </div>;
      })}
    </div>
    {!!launcher.length && <div className="flex shrink-0 items-center border-l border-(--mantine-color-default-border) px-1">
      <Menu position="bottom-end" width={190} shadow="md" zIndex={110} transitionProps={{ duration: 0 }}>
        <Menu.Target><ActionIcon ref={launcherRef} variant="subtle" color="gray" aria-label="Open plugin tab"><IconPlus size={17} /></ActionIcon></Menu.Target>
        <Menu.Dropdown>{launcher.map(item => <Menu.Item key={item.key} aria-label={item.label} leftSection={<span aria-hidden="true" className="flex items-center">{item.icon}</span>}
          rightSection={item.open ? <IconCheck size={14} aria-hidden="true" /> : undefined}
          onClick={item.select}>{item.label}</Menu.Item>)}</Menu.Dropdown>
      </Menu>
    </div>}
    {children}
  </div>;
}

export function panelTabId(id: string, key: string) { return `${id}-tab-${encodeURIComponent(key)}`; }
