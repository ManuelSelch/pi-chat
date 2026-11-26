import type { Server } from "node:http";

/** Identify this exact child incarnation before lifecycle code signals it. */
export function installInstanceRoute(server: Server): void {
  const id = process.env.PI_CHAT_INSTANCE_ID;
  const pid = process.pid;
  const handlers = server.listeners("request");
  server.removeAllListeners("request");
  server.on("request", (request, response) => {
    if (request.method === "GET" && request.url?.split("?")[0] === "/api/pi-chat/instance") {
      response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      response.end(JSON.stringify({ id: id ?? null, pid }));
      return;
    }
    for (const handler of handlers) handler.call(server, request, response);
  });
}
