// @vitest-environment jsdom
import "./setup.js";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { KaneoTask } from "../../contract.js";
import { TaskList } from "../components/TaskList.js";
import { TaskDetails } from "../components/TaskDetails.js";
import { MappingDialog } from "../components/MappingDialog.js";
import { ReadError } from "../components/ReadError.js";

const tasks: KaneoTask[] = [
  { id: "1", ticketId: "PIC-42", title: "Browse project tasks", status: "In progress", statusId: "in-progress", assignee: "Manuel", parentId: null },
  { id: "2", ticketId: "PIC-48", title: "Retain source links", status: "Backlog", statusId: "backlog", assignee: null, parentId: null },
];
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const statusProps = { statuses: [], statusSaving: false, statusDisabled: false, onChangeStatus: vi.fn() };
const wrapper = ({ children }: { children: ReactNode }) => <MantineProvider>{children}</MantineProvider>;

test("groups, counts, collapsed backlog and title/ticket search have readable identifiers", () => {
  const onSelect = vi.fn();
  const props = { tasks, query: "", collapsed: ["Backlog"], onSearch: vi.fn(), onToggle: vi.fn(), onSelect, nextStatuses: {}, changingTaskId: null, statusError: null, onChangeStatus: vi.fn() };
  const view = render(<TaskList {...props}/>, { wrapper });
  expect(screen.getByRole("button", { name: "Backlog (1)" }).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("button", { name: "PIC-48 Retain source links" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "PIC-42 Browse project tasks" }));
  expect(onSelect).toHaveBeenCalledWith("1");
  fireEvent.change(screen.getByRole("textbox", { name: "Search tasks" }), { target: { value: "PIC-42" } });
  expect(props.onSearch).toHaveBeenCalledWith("PIC-42");
  view.rerender(<TaskList {...props} query="source LINKS" collapsed={[]}/>);
  expect(screen.getByRole("button", { name: "PIC-48 Retain source links" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "PIC-42 Browse project tasks" })).toBeNull();
  view.rerender(<TaskList {...props} query="missing"/>);
  expect(screen.getByRole("status").textContent).toBe("No matching tasks");
});

test("subtasks nest in their own status group under a selectable context row", () => {
  const parent = { ...tasks[0]!, parentId: null };
  const child = { ...tasks[1]!, status: "Done" as const, statusId: "done", parentId: parent.id };
  const onSelect = vi.fn();
  const nextStatuses = { "In progress": { status: "In review" as const, statusId: "in-review", name: "In review" } };
  const props = { tasks: [child, parent], query: "", collapsed: [], onSearch: vi.fn(), onToggle: vi.fn(), onSelect, nextStatuses, changingTaskId: null, statusError: null, onChangeStatus: vi.fn() };
  const view = render(<TaskList {...props}/>, { wrapper });

  const done = within(screen.getByRole("region", { name: "Done" }));
  const inProgress = within(screen.getByRole("region", { name: "In progress" }));
  expect(done.getByRole("button", { name: "Done (1)" })).toBeTruthy();
  expect(inProgress.queryByText(child.title)).toBeNull();
  expect(inProgress.getByRole("button", { name: "Move PIC-42 to In review" })).toBeTruthy();
  expect(done.queryByRole("button", { name: "Move PIC-42 to In review" })).toBeNull();
  const subtasks = within(done.getByRole("list", { name: "Subtasks of PIC-42" }));
  expect(subtasks.getByRole("button", { name: "PIC-48 Retain source links" })).toBeTruthy();
  fireEvent.click(done.getByRole("button", { name: /PIC-42 Browse project tasks/ }));
  expect(onSelect).toHaveBeenCalledWith(parent.id);

  view.rerender(<TaskList {...props} query="source links"/>);
  expect(done.getByRole("button", { name: /PIC-42 Browse project tasks/ })).toBeTruthy();
  expect(inProgress.queryByText(parent.title)).toBeNull();
});

test("details and comments use safe Markdown without raw HTML or remote image beacons", async () => {
  const task = { ...tasks[0]!, description: "Browse tasks.\n\n## Acceptance criteria\n- One mapping\n\n![beacon](https://tracker.invalid/image.png)\n\n<script>alert(1)</script>\n\n[unsafe](javascript:alert(1))", comments: [{ id: "comment", author: "Manuel", content: "Keep **compact**. ![comment beacon](https://tracker.invalid/comment.png)" }] };
  const props = { task, tab: "details", onTab: vi.fn(), onBack: vi.fn(), ...statusProps };
  const view = render(<TaskDetails {...props}/>, { wrapper });
  await waitFor(() => expect(screen.getByRole("heading", { name: "Acceptance criteria" })).toBeTruthy());
  expect(screen.getByText("One mapping")).toBeTruthy();
  expect(view.container.querySelector("img, script")).toBeNull();
  expect(view.container.querySelector('a[href^="javascript:"]')).toBeNull();
  expect(screen.getByRole("tab", { name: /^Comments/ })).toBeTruthy();
  view.rerender(<TaskDetails {...props} tab="comments"/>);
  await waitFor(() => expect(screen.getByText("compact").tagName).toBe("STRONG"));
  expect(screen.getByText("Manuel")).toBeTruthy();
  expect(view.container.querySelector("img")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Back to task list" }));
  expect(props.onBack).toHaveBeenCalledOnce();
});

test("copies the selected task’s suggested worktree name and confirms success", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const task = { ...tasks[0]!, title: "Browse project tasks: search & filter!", description: "", comments: [] };
  render(<TaskDetails {...statusProps} task={task} tab="comments" onTab={vi.fn()} onBack={vi.fn()}/>, { wrapper });

  fireEvent.click(screen.getByRole("button", { name: "Copy suggested worktree name" }));

  expect(writeText).toHaveBeenCalledExactlyOnceWith("pic-42-browse-project-tasks-search-filter");
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Worktree name copied"));
});

test("reports a clipboard failure without claiming the worktree name was copied", async () => {
  const writeText = vi.fn().mockRejectedValue(new Error("Permission denied"));
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const task = { ...tasks[1]!, description: "", comments: [] };
  render(<TaskDetails {...statusProps} task={task} tab="comments" onTab={vi.fn()} onBack={vi.fn()}/>, { wrapper });

  fireEvent.click(screen.getByRole("button", { name: "Copy suggested worktree name" }));

  expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t copy");
  expect(screen.getByRole("status").textContent).toBe("");
});

test("mapping dialog remains editable after failed save and has no credential inputs", () => {
  const props = { opened: true, repository: "/code/repo/.git", workspaces: [{ id: "w", name: "Personal" }], projects: [{ id: "p", name: "Pi Chat" }], workspaceId: "w", projectId: "p", loading: false, projectsLoading: false, saving: false, error: { code: "unavailable", message: "Save failed. Retry." }, onWorkspace: vi.fn(), onProject: vi.fn(), onClose: vi.fn(), onSave: vi.fn(), onRetry: vi.fn() };
  const view = render(<MappingDialog {...props}/>, { wrapper });
  expect(screen.getByRole("dialog", { name: "Repository project" })).toBeTruthy();
  expect(screen.getByText("repo")).toBeTruthy();
  view.rerender(<MappingDialog {...props} repository={`C:\\code\\repo\\.git${"/\\".repeat(5_000)}`}/>);
  expect(screen.getByText("repo")).toBeTruthy();
  expect((screen.getByRole("combobox", { name: "Workspace" }) as HTMLInputElement).value).toBe("Personal");
  expect((screen.getByRole("combobox", { name: "Kaneo project" }) as HTMLInputElement).value).toBe("Pi Chat");
  expect(screen.queryByLabelText(/credential|API key/i)).toBeNull();
  expect(screen.getByRole("alert").textContent).toContain("Save failed. Retry.");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(props.onSave).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(props.onClose).toHaveBeenCalledOnce();
  props.onClose.mockClear();
  view.rerender(<MappingDialog {...props} saving/>);
  expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(props.onClose).not.toHaveBeenCalled();
});

test("authentication and unavailable failures provide distinct retry guidance", () => {
  const onRetry = vi.fn();
  const view = render(<ReadError error={{ code: "unauthorized", message: "Invalid server credentials" }} onRetry={onRetry}/>, { wrapper });
  expect(screen.getByRole("alert").textContent).toContain("Kaneo authentication failed (401)");
  expect(screen.getByRole("alert").textContent).toContain("KANEO_API_KEY");
  view.rerender(<ReadError error={{ code: "unavailable", message: "Try later" }} onRetry={onRetry}/>);
  expect(screen.getByRole("alert").textContent).toContain("Kaneo is unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(onRetry).toHaveBeenCalledOnce();
});
