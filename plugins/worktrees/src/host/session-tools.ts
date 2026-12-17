import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { PluginAgentSessions } from "@manuelselch/pi-sdk/plugins";
import { Type } from "typebox";
import { resolveWorktreeSessionTarget } from "./git.js";

const path = Type.String({ minLength: 1, maxLength: 4096, description: "Path to the root of an existing linked worktree (absolute or relative to this session)." });
const text = (value: string) => [{ type: "text" as const, text: value }];

export function createWorktreeSessionTools(resolveTarget = resolveWorktreeSessionTarget) {
  return (pi: Pick<ExtensionAPI, "on" | "registerTool">, sessions: PluginAgentSessions) => {
    let pendingMove: { sessionId: string; resolveProjectPath: () => Promise<string> } | undefined;
    const assertActive = () => {
      if (sessions.signal.aborted) throw new Error("Worktrees is no longer active.");
    };
    const recheck = (cwd: string, target: string) => async () => {
      const verified = await resolveTarget(cwd, target);
      if (verified !== target) throw new Error("The confirmed worktree path has changed.");
      return verified;
    };
    pi.on("session_shutdown", () => { pendingMove = undefined; });
    pi.on("agent_settled", ({ aborted }) => {
      const move = pendingMove;
      pendingMove = undefined;
      if (move && !aborted && !sessions.signal.aborted) sessions.relocateWhenIdle(move.sessionId, move.resolveProjectPath);
    });

    pi.registerTool({
      name: "worktree_move_session",
      label: "Move session to worktree",
      description: "Continue this conversation in an existing linked worktree of the same repository. Use only at the user's request, after creating or locating the worktree. Requires confirmation. Make it your final tool call: the session stays in the source checkout until this turn settles.",
      parameters: Type.Object({ path }),
      executionMode: "sequential",
      async execute(_id, input, signal, _update, ctx) {
        if (pendingMove) throw new Error("This turn already has a pending session move.");
        const cwd = ctx.cwd;
        const target = await resolveTarget(cwd, input.path);
        assertActive();
        if (signal?.aborted || !ctx.hasUI || !await ctx.ui.confirm("Move this conversation?", `Continue this conversation in:\n${target}\n\nThe original transcript stays saved.`) || signal?.aborted)
          return { content: text("Move cancelled."), details: undefined };
        assertActive();
        pendingMove = { sessionId: ctx.sessionManager.getSessionId(), resolveProjectPath: recheck(cwd, target) };
        return { content: text(`Move approved for ${target}. It will be attempted after this turn settles; do not make more changes in the source checkout.`), details: undefined, terminate: true };
      },
    });

    pi.registerTool({
      name: "worktree_start_session",
      label: "Start session in worktree",
      description: "Start a separate, fresh Pi Chat session in an existing linked worktree of the same repository and submit the kickoff. Use only at the user's request, e.g. after checking out a PR to run its review workflow. Requires confirmation; does not switch the current view.",
      parameters: Type.Object({ path, kickoff: Type.String({ minLength: 1, maxLength: 16000, description: "Self-contained first message or the requested Pi review slash command. Shell input is not allowed." }) }),
      executionMode: "sequential",
      async execute(_id, input, signal, _update, ctx) {
        const kickoff = input.kickoff.trim();
        if (!kickoff || kickoff.startsWith("!")) throw new Error("Supply a kickoff message or Pi slash command, not shell input.");
        const cwd = ctx.cwd;
        const target = await resolveTarget(cwd, input.path);
        assertActive();
        if (signal?.aborted || !ctx.hasUI || !await ctx.ui.confirm("Start a separate worktree session?", `Worktree: ${target}\n\nPi will load the target checkout's project configuration and extensions.\n\nFirst input:\n${kickoff}`) || signal?.aborted)
          return { content: text("Session start cancelled."), details: undefined };
        assertActive();
        await recheck(cwd, target)();
        assertActive();
        if (signal?.aborted) return { content: text("Session start cancelled."), details: undefined };
        const sessionId = await sessions.startSession(ctx.sessionManager.getSessionId(), target, kickoff);
        return { content: text(`Started a separate session in ${target} (${sessionId}) and submitted the kickoff. It is available in Pi Chat's session list.`), details: { sessionId, projectPath: target } };
      },
    });
  };
}
