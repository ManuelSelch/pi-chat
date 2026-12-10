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

/** Sample content lives only in the browser driver's owned temporary projects. */
export const showcaseExtension: ExtensionFactory = pi => {
  pi.on("session_start", async (_event, ctx) => {
    const cwd = realpathSync(ctx.cwd);
    assert(cwd.startsWith(join(realpathSync(tmpdir()), "pi-chat-driver-")), "Showcase must use an isolated driver project");
    assert(cwd.includes(`${sep}pi-chat-demo`), "Showcase needs a named demo project");
    if (existsSync(join(cwd, ".git"))) return;
    const git = (...args: string[]) => execFileSync("git", ["-C", cwd, "-c", "user.name=Pi Chat Demo", "-c", "user.email=demo@example.invalid", ...args], { stdio: "pipe" });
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
