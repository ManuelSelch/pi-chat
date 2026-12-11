import assert from "node:assert/strict";
import { test } from "node:test";
import { RequestScope } from "../request-scope.ts";

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test("refresh invalidates old tasks and details while dialog requests remain independent", () => {
  const scope = new RequestScope();
  const tasks = scope.begin("data");
  const detail = scope.begin("detail");
  const dialog = scope.begin("dialog");
  scope.begin("data");
  scope.begin("detail");
  assert.equal(tasks(), false);
  assert.equal(detail(), false);
  assert.equal(dialog(), true);
});

test("late completions from a previous session, including save, never commit", async () => {
  const scope = new RequestScope();
  const response = deferred();
  const current = scope.begin("save");
  let selectedMapping = "new session";
  const pending = response.promise.then(value => { if (current()) selectedMapping = value; });
  scope.dispose();
  response.resolve("previous session mapping");
  await pending;
  assert.equal(selectedMapping, "new session");
  assert.equal(scope.begin("data")(), false);
});

test("selecting another workspace ignores an older projects response", async () => {
  const scope = new RequestScope();
  const old = deferred();
  const current = scope.begin("projects");
  let projects = ["new workspace project"];
  const pending = old.promise.then(value => { if (current()) projects = value; });
  scope.begin("projects");
  old.resolve(["old workspace project"]);
  await pending;
  assert.deepEqual(projects, ["new workspace project"]);
});
