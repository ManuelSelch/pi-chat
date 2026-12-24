import { Text, TextInput } from "@mantine/core";
import { IconTerminal2 } from "@tabler/icons-react";
import { pluginViews, type PluginView } from "./plugin-views";
import { tabId } from "./TabStrip";

const activity = [
  { label: "Mon", count: 6 }, { label: "Tue", count: 9 }, { label: "Wed", count: 4 },
  { label: "Thu", count: 11 }, { label: "Fri", count: 8 }, { label: "Sat", count: 2 }, { label: "Sun", count: 0 },
];

type Props = { active?: PluginView; input: string; onInput(value: string): void };

export function PluginViews({ active, input, onInput }: Props) {
  return <>{pluginViews.map(({ id, label }) => <section key={id} id={`view-${id}`} className="plugin-view" role="tabpanel"
    aria-labelledby={tabId(id)} hidden={active !== id} data-element={`${label} panel`}>
    <div className="file-heading"><Text size="sm" fw={600}>{label}</Text><Text size="xs" c="dimmed">{id === "terminal" ? "pi-chat" : "Last 7 days"}</Text></div>
    {id === "terminal" ? <div className="terminal-sample">
      <Text size="xs" ff="monospace" c="dimmed">% git status --short</Text>
      <Text size="xs" ff="monospace" mb="md"> M src/client.ts<br /> M src/review/send-review.ts</Text>
      <TextInput className="terminal-input" size="xs" variant="unstyled" aria-label="Mock terminal input" placeholder="Type to try switching tabs" value={input}
        leftSection={<IconTerminal2 size={14} />} onChange={event => onInput(event.currentTarget.value)} />
    </div> : id === "activity" ? <figure className="activity-sample">
      <figcaption>Sessions per day</figcaption>
      <ul>{activity.map(({ label: day, count }) => <li key={day}>
        <span>{day}</span><meter min={0} max={12} value={count} aria-label={`${day}: ${count} sessions`} /><span>{count}</span>
      </li>)}</ul>
    </figure> : <dl className="usage-sample">
      <div><dt>Input tokens</dt><dd>126,400</dd></div>
      <div><dt>Output tokens</dt><dd>18,200</dd></div>
      <div><dt>Cache read</dt><dd>92,800</dd></div>
    </dl>}
  </section>)}</>;
}
