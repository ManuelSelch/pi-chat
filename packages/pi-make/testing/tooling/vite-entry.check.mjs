import assert from "node:assert/strict";
import test from "node:test";
import { resolveConfig } from "vite";

test("build metadata contains only the Pi Chat identity and no runtime version proxy", async () => {
  const config = await resolveConfig({}, "serve");

  const identity = JSON.parse(config.define.__PI_CHAT_BUILD__);
  assert.deepEqual(Object.keys(identity), ["chat"]);
  assert.equal(typeof identity.chat, "string");
  assert.ok(identity.chat.length > 0);
  assert.equal(config.server.proxy["/api/pi-chat/version"], undefined);
});

test("development dependency scanning excludes independent mockups", async () => {
  const config = await resolveConfig({}, "serve");

  assert.deepEqual(config.optimizeDeps.entries, ["index.html"]);
});
