import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { realpath } from "node:fs/promises";
import type { WorktreePushIdentity, WorktreePushInspection, WorktreePushValue } from "../contract.js";
import { GitFailure } from "./git.js";

/** Every push-related subprocess is bounded and cannot prompt for credentials. */
function run(path: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("/usr/bin/git", ["-C", path, ...args], {
      encoding: "utf8", timeout: 30_000, maxBuffer: 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", GIT_ASKPASS: "/usr/bin/false", SSH_ASKPASS: "/usr/bin/false", GIT_SSH_COMMAND: "ssh -oBatchMode=yes -oConnectTimeout=10 -oStrictHostKeyChecking=yes" },
    }, (error, stdout, stderr) => {
      if (error) reject(Object.assign(error, { stderr: String(stderr), stdout: String(stdout) }));
      else resolve(String(stdout));
    });
  });
}

async function config(path: string, key: string): Promise<string[]> {
  const value = await run(path, ["config", "--null", "--get-all", key]).catch(error => {
    if (error.code === 1) return "";
    throw error;
  });
  return value.split("\0").filter(Boolean);
}

export function samePushIdentity(a: WorktreePushIdentity, b: WorktreePushIdentity): boolean {
  return a.sourcePath === b.sourcePath && a.sourceHead === b.sourceHead && a.sourceBranch === b.sourceBranch
    && a.upstream?.remote === b.upstream?.remote && a.upstream?.branch === b.upstream?.branch
    && a.remoteConfiguration === b.remoteConfiguration;
}

export async function inspectPush(projectPath: string): Promise<Omit<WorktreePushInspection, "busy">> {
  try {
    const sourcePath = await realpath((await run(projectPath, ["rev-parse", "--show-toplevel"])).trim());
    const sourceHead = (await run(sourcePath, ["rev-parse", "--verify", "HEAD"])).trim();
    const sourceBranch = (await run(sourcePath, ["symbolic-ref", "--quiet", "HEAD"]).catch(error => {
      if (error.code === 1) return "";
      throw error;
    })).trim().replace(/^refs\/heads\//, "") || null;
    const remotes = (await run(sourcePath, ["remote"])).split("\n").filter(Boolean);
    // Hash the effective configuration, including URL rewrites, instead of exposing credentials.
    const remoteConfiguration = createHash("sha256").update(await run(sourcePath, ["config", "--null", "--list"])).digest("hex");
    let upstream: WorktreePushIdentity["upstream"] = null;
    if (sourceBranch) {
      const remote = await config(sourcePath, `branch.${sourceBranch}.remote`);
      const merge = await config(sourcePath, `branch.${sourceBranch}.merge`);
      if (remote.length > 1 || merge.length > 1) throw new GitFailure("Multiple upstream destinations are not supported.", "invalid-remote");
      if (remote.length && merge.length) upstream = { remote: remote[0]!, branch: merge[0]!.replace(/^refs\/heads\//, "") };
    }
    let ahead: number | null = null;
    if (upstream) {
      const count = await run(sourcePath, ["rev-list", "--count", "@{upstream}..HEAD"]).catch(() => null);
      if (count !== null) ahead = Number(count.trim());
    }
    const expected = { sourcePath, sourceHead, sourceBranch, upstream, remoteConfiguration };
    return { sourcePath, sourceHead, sourceBranch, upstream, remotes, ahead, upToDate: ahead === null ? null : ahead === 0, expected };
  } catch (error) {
    if (error instanceof GitFailure) throw error;
    throw new GitFailure("The current checkout is unavailable.", "workspace-unavailable");
  }
}

export async function push(expected: WorktreePushIdentity, remote: string | undefined, setUpstream: boolean): Promise<WorktreePushValue> {
  const actual = await inspectPush(expected.sourcePath);
  if (!samePushIdentity(actual.expected, expected)) throw new GitFailure("The checkout changed. Review it again before pushing.", "context-changed");
  if (!actual.sourceBranch) throw new GitFailure("Attach HEAD to a branch before pushing.", "detached-head");
  if (!actual.remotes.length) throw new GitFailure("Configure a remote before pushing.", "no-remote");
  if (!actual.upstream && (!remote || !setUpstream)) throw new GitFailure("Select a remote and confirm setting upstream before the first push.", "upstream-required");
  const destination = actual.upstream?.remote ?? remote!;
  const branch = actual.upstream?.branch ?? actual.sourceBranch;
  if (!actual.remotes.includes(destination) || destination.startsWith("-") || (actual.upstream && remote && remote !== destination))
    throw new GitFailure("Select the configured upstream remote.", "invalid-remote");
  try {
    await run(expected.sourcePath, ["check-ref-format", `refs/heads/${branch}`]);
    const merge = await config(expected.sourcePath, `branch.${actual.sourceBranch}.merge`);
    if (actual.upstream && !merge[0]?.startsWith("refs/heads/")) throw new GitFailure("The upstream must name a branch.", "invalid-remote");
    const urls = (await run(expected.sourcePath, ["remote", "get-url", "--push", "--all", destination])).split("\n").filter(Boolean);
    const mirror = await config(expected.sourcePath, `remote.${destination}.mirror`);
    if (urls.length !== 1 || mirror.some(value => !/^(false|no|off|0)$/i.test(value)))
      throw new GitFailure("Multiple push URLs and mirror remotes are not supported.", "invalid-remote");
    const fetchMappings = await config(expected.sourcePath, `remote.${destination}.fetch`);
    for (const mapping of fetchMappings) {
      const target = mapping.replace(/^\+/, "").split(":");
      if (target.length !== 2 || !target[1]?.startsWith(`refs/remotes/${destination}/`))
        throw new GitFailure("The remote has unsafe fetch mappings.", "invalid-remote");
      await run(expected.sourcePath, ["check-ref-format", "--refspec-pattern", target[1]]);
    }
    const confirmed = await inspectPush(expected.sourcePath);
    if (!samePushIdentity(confirmed.expected, expected)) throw new GitFailure("The checkout changed. Review it again before pushing.", "context-changed");
    // No implicit refspecs, tags, submodule pushes, force, or mirror behavior.
    await run(expected.sourcePath, ["-c", "push.followTags=false", "-c", "push.recurseSubmodules=no", "-c", "protocol.ext.allow=never", "push", "--porcelain", "--no-force", "--no-follow-tags", "--recurse-submodules=no", "--", destination, `${expected.sourceHead}:refs/heads/${branch}`]);
    if (!actual.upstream) {
      try {
        await run(expected.sourcePath, ["config", `branch.${expected.sourceBranch}.remote`, destination]);
        await run(expected.sourcePath, ["config", `branch.${expected.sourceBranch}.merge`, `refs/heads/${branch}`]);
      } catch {
        throw new GitFailure("The branch was published, but setting its upstream failed. Check branch configuration before retrying.", "push-failed");
      }
    }
    return { remote: destination, branch, head: actual.sourceHead };
  } catch (error) {
    if (error instanceof GitFailure) throw error;
    const output = `${(error as { stdout?: string }).stdout ?? ""}\n${(error as { stderr?: string }).stderr ?? ""}`;
    if (!(error as { killed?: boolean; signal?: string }).killed && !(error as { signal?: string }).signal && /\[rejected\]|\[remote rejected\]|non-fast-forward|fetch first|pre-receive hook declined/i.test(output))
      throw new GitFailure("The remote rejected the push. Reconcile the branch before retrying.", "push-rejected");
    throw new GitFailure("Push outcome is unconfirmed. Check the remote branch before retrying; publication may have succeeded.", "push-failed");
  }
}
