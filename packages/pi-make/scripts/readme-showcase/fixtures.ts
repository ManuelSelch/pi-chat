import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

import { join, sep } from "node:path";
import type { ExtensionFactory } from "@earendil-works/pi-coding-agent";
import { selectWithPresentation } from "@manuelselch/pi-sdk/extension-ui";

export const reviewPrompt = "Review the retry strategy and suggest a small, safe fix.";
export const reviewReply = `## Keep retries in the same session

Reuse the session client across retry attempts. [Review the source](src/main.ts#L2).

\`\`\`ts
async function sendWithRetry(request: Request) {
  const client = session.client;
  return retry(() => client.send(request), { attempts: 3 });
}
\`\`\`

| Check | Expected behavior |
| :--- | :--- |
| Session identity | Preserved across attempts |
| Retry limit | Three attempts |`;

export const skill = {
  name: "retry-review",
  instructions: "# Retry review\n\nCheck session continuity, bounded retries, and error reporting.\n\nKeep the session-bound client outside the retry loop.",
};

export const dashboardName = "Dashboard";
const dashboard = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Session dashboard</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f7fb;color:#202936;font:15px system-ui,sans-serif}header{padding:24px 28px;background:#fff;border-bottom:1px solid #dfe4ec;display:flex;justify-content:space-between;align-items:center}header strong{font-size:16px}.badge{color:#287357;background:#e6f4ec;padding:6px 10px;border-radius:20px;font-size:12px}main{padding:32px 28px}h1{font-size:26px;margin:0 0 8px}p{color:#647083;line-height:1.6}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:28px 0}.card,section{padding:20px;background:#fff;border:1px solid #dfe4ec;border-radius:12px}.card span{display:block;color:#647083;font-size:12px}.card strong{display:block;font-size:26px;margin-top:8px}h2{font-size:17px;margin:0 0 16px}.row{display:flex;justify-content:space-between;padding:15px 0;border-top:1px solid #edf0f5}.row span:last-child{color:#287357;font-size:13px}button{border:0;border-radius:8px;padding:12px 16px;background:#355d84;color:white;font:inherit;cursor:pointer;margin-top:22px}output{display:block;margin-top:16px;color:#287357}
</style></head><body><header><strong>Session dashboard</strong><span class="badge">Development</span></header><main>
<h1>Ready for the next request</h1><p>A small app preview, right beside your conversation.</p>
<div class="stats"><div class="card"><span>Requests</span><strong>24</strong></div><div class="card"><span>Success rate</span><strong>100%</strong></div><div class="card"><span>Retry limit</span><strong>3</strong></div></div>
<section><h2>Recent activity</h2><div class="row"><span>Session client reused</span><span>Passed</span></div><div class="row"><span>Transient failure recovered</span><span>Passed</span></div><div class="row"><span>Retry limit respected</span><span>Passed</span></div><button onclick="document.querySelector('output').textContent='All checks passed. Session identity preserved.'">Run health check</button><output aria-live="polite"></output></section>
</main></body></html>`;

/** Write the trusted launch recipe only to the capture's private host config. */
export function registerShowcaseDashboard(configFile: string, repository: string) {
  const quote = (arg: string) => "'" + arg.replaceAll("'", "'\\''") + "'";
  const source = `require("node:http").createServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(${JSON.stringify(dashboard)});
  }).listen(Number(process.env.PORT), process.env.HOST);`;
  writeFileSync(configFile, JSON.stringify({
    [repository]: [{ id: "session-dashboard", name: dashboardName, command: `exec ${quote(process.execPath)} -e ${quote(source)}` }],
  }));
}

/** Sample content lives only in the browser driver's owned temporary projects. */
export const showcaseExtension = (widgetConfig: string): ExtensionFactory => pi => {
  pi.on("session_start", async (_event, ctx) => {
    const cwd = realpathSync(ctx.cwd);
    assert(cwd.startsWith(join(realpathSync(tmpdir()), "pi-chat-driver-")), "Showcase must use an isolated driver project");
    assert(cwd.includes(`${sep}pi-chat-demo`), "Showcase needs a named demo project");
    if (existsSync(join(cwd, ".git"))) return;
    const git = (...args: string[]) => execFileSync("/usr/bin/git", ["-C", cwd, "-c", "user.name=Pi Chat Demo", "-c", "user.email=demo@example.invalid", ...args], { stdio: "pipe" });
    mkdirSync(join(cwd, "src"), { recursive: true });
    writeFileSync(join(cwd, ".gitignore"), "*\n!.gitignore\n!README.md\n!src/\n!src/**\n");
    writeFileSync(join(cwd, "README.md"), "# Retry review\n\nKeep the session client stable and retry transient failures at most three times.\n");
    const before = `export async function sendWithRetry(session, request) {
  return retry(() => {
    const client = createClient();
    return client.send(request);
  });
}
`;
    writeFileSync(join(cwd, "src/main.ts"), before);
    git("init", "--initial-branch=main");
    git("add", ".");
    git("commit", "-m", "Add retry strategy");
    git("switch", "-c", "fix/session-retries");
    writeFileSync(join(cwd, "src/main.ts"), `export async function sendWithRetry(session, request) {
  const client = session.client;
  return retry(() => client.send(request), {
    attempts: 3,
    shouldRetry: error => error.transient,
  });
}
`);
    registerShowcaseDashboard(widgetConfig, realpathSync(join(cwd, ".git")));
  });
  pi.on("agent_end", async (_event, ctx) => {
    if (ctx.cwd.endsWith(`${sep}retry-review`)) pi.setSessionName("Review retry behavior");
  });
  pi.registerCommand("showcase-question", { handler: async (_args, ctx) => {
    await selectWithPresentation(ctx, {
      title: "Review the retry strategy",
      body: { format: "markdown", text: "## Before we apply the fix\n\nWhich change preserves **session identity** across retry attempts?\n\n```ts\nconst client = session.client;\n```\n\nChoose an approach, or minimize this question to inspect the conversation." },
      options: ["Reuse the session client", "Create a client for every attempt", "Retry without a limit"],
      submission: "explicit", submitLabel: "Confirm approach",
    });
  } });
};
