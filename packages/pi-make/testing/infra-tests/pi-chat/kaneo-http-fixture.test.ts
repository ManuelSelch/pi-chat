import { afterEach, expect, it } from "vitest";
import { KaneoHttpFixture } from "../../infra/pi-chat/fixtures/kaneo-http-fixture.js";

let fixture: KaneoHttpFixture | undefined;
afterEach(async () => { await fixture?.dispose(); fixture = undefined; });
async function start() { fixture = new KaneoHttpFixture(); await fixture.start(); return fixture; }
function read(service: KaneoHttpFixture, path: string) { return fetch(`${service.apiUrl}${path}`, { headers: { authorization: `Bearer ${service.apiKey}` } }); }

it("stays lazy until prepared and captures authenticated official read shapes", async () => {
  fixture = new KaneoHttpFixture();
  expect(fixture.started).toBe(false);
  await fixture.start();
  expect(await (await read(fixture, "/workspace")).json()).toMatchObject([{ id: "personal", name: "Personal" }]);
  expect(await (await read(fixture, "/project?workspaceId=personal")).json()).toMatchObject([{ id: "pi-chat", slug: "PIC" }, { id: "studio-pilot", slug: "STU" }]);
  expect(await (await read(fixture, "/project/pi-chat")).json()).toMatchObject({ workspaceId: "personal", slug: "PIC" });
  const board = await (await read(fixture, "/task/tasks/pi-chat?page=1&limit=100")).json();
  expect(board.pagination).toEqual({ total: 6, page: 1, pageSize: 100, totalPages: 1, relatedPage: 1, relatedPageSize: 100, relatedTotalPages: 1 });
  expect(board.data.columns.map((column: { tasks: unknown[] }) => column.tasks.length)).toEqual([2, 1, 1, 2, 0]);
  expect(await (await read(fixture, "/task/pic-42")).json()).toMatchObject({ id: "pic-42", number: 42, status: "in-progress", assigneeName: "Manuel", description: expect.stringContaining("## Acceptance criteria") });
  expect(await (await read(fixture, "/activity/pic-42")).json()).toMatchObject([{ type: "comment", taskId: "pic-42", userId: "manuel", externalUserName: null }]);
  expect(await (await read(fixture, "/workspace/personal/members")).json()).toMatchObject([{ id: "manuel", name: "Manuel" }]);
  expect(fixture.requests).toHaveLength(7);
  expect(fixture.requests.every(request => request.method === "GET" && request.authorization === `Bearer ${fixture!.apiKey}`)).toBe(true);
});

it("fails only the next read, restores board data, and retains request evidence", async () => {
  const service = await start();
  for (const status of [401, 503] as const) {
    service.failNextRead(status);
    expect((await read(service, "/workspace")).status).toBe(status);
    expect((await read(service, "/workspace")).status).toBe(200);
  }
  service.emptyProject("Pi Chat");
  const empty = await (await read(service, "/task/tasks/pi-chat")).json();
  expect(empty.pagination.total).toBe(0);
  expect(empty.data.columns.every((column: { tasks: unknown[] }) => column.tasks.length === 0)).toBe(true);
  service.failNextRead(503);
  service.restore();
  expect((await (await read(service, "/task/tasks/pi-chat")).json()).pagination.total).toBe(6);
  expect(service.requests).toHaveLength(6);
});

it("holds only the next matching board and waits for its real HTTP response to settle", async () => {
  const service = await start();
  service.holdNextTasks("Pi Chat");
  let settled = false;
  const held = read(service, "/task/tasks/pi-chat?page=1&limit=100").then(async response => { const body = await response.json(); settled = true; return body; });
  await service.pendingTasks("Pi Chat");
  expect(service.hasPendingTasks("Pi Chat")).toBe(true);
  expect(settled).toBe(false);
  expect((await read(service, "/task/tasks/studio-pilot")).status).toBe(200);
  expect((await read(service, "/task/tasks/pi-chat")).status).toBe(200);
  expect(settled).toBe(false);
  await service.releaseTasks("Pi Chat");
  expect((await held).pagination.total).toBe(6);
  expect(settled).toBe(true);
  expect(service.hasPendingTasks("Pi Chat")).toBe(false);
});

it("returns a status receipt and changes only the addressed instance's task", async () => {
  const service = await start();
  const response = await fetch(`${service.apiUrl}/task/status/pic-42`, {
    method: "PUT", headers: { authorization: `Bearer ${service.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ status: "done" }),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ id: "pic-42", projectId: "pi-chat", status: "done" });
  expect(await (await read(service, "/task/pic-42")).json()).toMatchObject({ status: "done" });

  const other = new KaneoHttpFixture();
  try {
    await other.start();
    expect(await (await read(other, "/task/pic-42")).json()).toMatchObject({ status: "in-progress" });
  } finally { await other.dispose(); }
});

it("rejects unauthenticated reads and unsupported mutations instead of masking invalid host behavior", async () => {
  const service = await start();
  expect((await fetch(`${service.apiUrl}/workspace`)).status).toBe(401);
  expect((await fetch(`${service.apiUrl}/task/pic-42`, { method: "POST", headers: { authorization: `Bearer ${service.apiKey}` } })).status).toBe(405);
  expect((await read(service, "/not-an-endpoint")).status).toBe(404);
  await service.dispose();
  await service.dispose();
});
