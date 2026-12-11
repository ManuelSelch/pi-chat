import { lazy, Suspense } from "react";
import { ActionIcon, Group, Tabs, Text, Title } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import type { KaneoTaskDetail } from "../../contract.js";
import { StatusIcon } from "./TaskList.js";
import { CopyWorktreeName } from "./CopyWorktreeName.js";

// The shared document renderer skips raw HTML, rejects unsafe URLs and replaces
// images with alt text, so task descriptions/comments cannot send image beacons.
const Markdown = lazy(() => import("@manuelselch/pi-code-review/markdown").then(module => ({ default: module.MarkdownPreview })));
function SafeMarkdown({ content }: { content: string }) {
  return <Suspense fallback={<Text role="status" size="xs">Loading Markdown…</Text>}><Markdown content={content}/></Suspense>;
}
export function BackButton({ onBack }: { onBack(): void }) {
  return <ActionIcon aria-label="Back to task list" variant="subtle" color="gray" size={28} onClick={onBack}><IconArrowLeft size={17}/></ActionIcon>;
}
export function TaskDetails({ task, tab, onTab, onBack }: { task: KaneoTaskDetail; tab: string | null; onTab(value: string | null): void; onBack(): void }) {
  return <section aria-label={`Task ${task.ticketId}`} className="min-h-0 flex-1 overflow-y-auto p-3">
    <Group gap="xs" mb="sm">
      <BackButton onBack={onBack}/><Text size="xs" c="dimmed">{task.ticketId}</Text>
      <CopyWorktreeName key={task.id} ticketId={task.ticketId} title={task.title}/>
    </Group>
    <Title order={3} size="md" className="break-words" mb="md">{task.title}</Title>
    <Group gap="md" mb="md"><Group gap={6}><StatusIcon status={task.status}/><Text size="xs">{task.status}</Text></Group><Text size="xs" c="dimmed">Assignee: {task.assignee || "Unassigned"}</Text></Group>
    <Tabs value={tab} onChange={onTab} keepMounted={false}>
      <Tabs.List><Tabs.Tab value="details">Details</Tabs.Tab><Tabs.Tab value="comments" aria-label="Comments" rightSection={<Text component="span" size="xs" c="dimmed">{task.comments.length}</Text>}>Comments</Tabs.Tab></Tabs.List>
      <Tabs.Panel value="details" pt="md"><SafeMarkdown content={task.description}/></Tabs.Panel>
      <Tabs.Panel value="comments" pt="md">
        {task.comments.length ? task.comments.map(comment => <article key={comment.id} className="mb-4"><Text fw={600} size="xs" mb={4}>{comment.author}</Text><SafeMarkdown content={comment.content}/></article>) : <Text size="xs" c="dimmed">No comments</Text>}
      </Tabs.Panel>
    </Tabs>
  </section>;
}
