import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { afterEach, expect, it, vi } from "vitest";
import { installInstanceRoute } from "../instance-route.js";

afterEach(() => vi.unstubAllEnvs());

it("serves the captured child incarnation without caching", () => {
  vi.stubEnv("PI_CHAT_INSTANCE_ID", "child-incarnation");
  const server = createServer();
  installInstanceRoute(server);
  vi.stubEnv("PI_CHAT_INSTANCE_ID", "changed-after-start");
  const response = { writeHead: vi.fn(), end: vi.fn() };

  server.emit("request", { method: "GET", url: "/api/pi-chat/instance?probe=1" } as IncomingMessage, response as unknown as ServerResponse);

  expect(response.writeHead).toHaveBeenCalledWith(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  expect(JSON.parse(response.end.mock.calls[0]![0])).toEqual({ id: "child-incarnation", pid: process.pid });
});
it("does not advertise a managed incarnation for a manually launched host", () => {
  vi.stubEnv("PI_CHAT_INSTANCE_ID", undefined);
  const server = createServer();
  installInstanceRoute(server);
  const response = { writeHead: vi.fn(), end: vi.fn() };

  server.emit("request", { method: "GET", url: "/api/pi-chat/instance" } as IncomingMessage, response as unknown as ServerResponse);

  expect(JSON.parse(response.end.mock.calls[0]![0])).toEqual({ id: null, pid: process.pid });
});
it("preserves existing request handlers for every other route", () => {
  const original = vi.fn();
  const server = createServer(original);
  installInstanceRoute(server);
  const request = { method: "GET", url: "/health" };
  const response = {};

  server.emit("request", request, response);

  expect(original).toHaveBeenCalledWith(request, response);
});
