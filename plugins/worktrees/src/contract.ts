import { z } from "zod";
import { defineRemoteContract } from "@manuelselch/pi-sdk/plugins";

/** Classified failures surfaced inline; unexpected exceptions stay sanitized by Server. */
export const worktreeErrorCodeSchema = z.enum([
  "invalid-branch",
  "branch-in-use",
  "workspace-unavailable",
  "git-failed",
  "session-busy",
  "session-initialization",
  "dirty-checkout",
  "discard-required",
  "merge-conflict",
  "primary-checkout",
  "context-changed",
  "cleanup-failed",
  "no-remote",
  "detached-head",
  "upstream-required",
  "invalid-remote",
  "push-rejected",
  "push-failed",
]);

export const worktreeLaunchContextSchema = z.object({
  repositoryName: z.string(),
  repositoryPath: z.string(),
  local: z.array(z.string()),
  remote: z.array(z.string()),
  defaultBase: z.string(),
}).strict();
export type WorktreeLaunchContext = z.infer<typeof worktreeLaunchContextSchema>;

export const worktreeContextSchema = z.object({
  repositoryName: z.string(),
  branches: z.array(z.string()),
  currentBranch: z.string(),
  defaultBase: z.string(),
  primary: z.boolean(),
}).strict();

export const worktreeIdentitySchema = z.object({
  sourcePath: z.string(),
  sourceHead: z.string(),
  targetPath: z.string(),
  targetBranch: z.string(),
  targetHead: z.string(),
}).strict();

export const worktreeInspectionSchema = z.object({
  primary: z.boolean(),
  sourceBranch: z.string(),
  targetBranch: z.string(),
  commits: z.number().int().nonnegative(),
  files: z.number().int().nonnegative(),
  dirtySource: z.boolean(),
  dirtyTarget: z.boolean(),
  merged: z.boolean(),
  sessions: z.number().int().nonnegative(),
  busy: z.boolean(),
  expected: worktreeIdentitySchema,
}).strict();

const pushUpstreamSchema = z.object({ remote: z.string(), branch: z.string() }).strict();

export const worktreePushIdentitySchema = z.object({
  sourcePath: z.string(),
  sourceHead: z.string(),
  sourceBranch: z.string().nullable(),
  upstream: pushUpstreamSchema.nullable(),
  /** Fingerprint only: never expose configured URLs or credentials. */
  remoteConfiguration: z.string(),
}).strict();

export const worktreePushInspectionSchema = z.object({
  sourcePath: z.string(),
  sourceHead: z.string(),
  sourceBranch: z.string().nullable(),
  remotes: z.array(z.string()),
  upstream: pushUpstreamSchema.nullable(),
  ahead: z.number().int().nonnegative().nullable(),
  upToDate: z.boolean().nullable(),
  busy: z.boolean(),
  expected: worktreePushIdentitySchema,
}).strict();

export const worktreePushValueSchema = z.object({ remote: z.string(), branch: z.string(), head: z.string() }).strict();

export const worktreeSessionSchema = z.object({
  sessionId: z.string().min(1),
  projectPath: z.string().min(1),
}).strict();

const error = z.object({
  ok: z.literal(false),
  error: z.object({ code: worktreeErrorCodeSchema, message: z.string() }),
}).strict();

function result<T extends z.ZodType>(value: T) {
  return z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), value }).strict(), error]);
}

export const worktreesContract = defineRemoteContract({
  id: "worktrees",
  version: 2,
  methods: {
    context: {
      input: z.object({ sessionId: z.string().min(1) }).strict(),
      output: result(worktreeContextSchema),
    },
    "launch-context": {
      input: z.object({ projectPath: z.string().min(1) }).strict(),
      output: result(worktreeLaunchContextSchema),
    },
    "add-checkout": {
      input: z.object({ projectPath: z.string().min(1), branch: z.string().min(1), base: z.string().min(1) }).strict(),
      output: result(z.object({ projectPath: z.string().min(1) }).strict()),
    },
    inspect: {
      input: z.object({ sessionId: z.string().min(1) }).strict(),
      output: result(worktreeInspectionSchema),
    },
    "inspect-push": {
      input: z.object({ sessionId: z.string().min(1) }).strict(),
      output: result(worktreePushInspectionSchema),
    },
    push: {
      input: z.object({ sessionId: z.string().min(1), expected: worktreePushIdentitySchema, remote: z.string().min(1).optional(), setUpstream: z.boolean() }).strict(),
      output: result(worktreePushValueSchema),
    },
    merge: {
      input: z.object({ sessionId: z.string().min(1), remove: z.boolean(), expected: worktreeIdentitySchema }).strict(),
      output: result(z.object({ merged: z.boolean(), removed: z.boolean() }).strict()),
    },
    remove: {
      input: z.object({ sessionId: z.string().min(1), discard: z.boolean(), expected: worktreeIdentitySchema }).strict(),
      output: result(z.object({ merged: z.boolean(), removed: z.boolean() }).strict()),
    },
    "fresh-session": {
      input: z.object({ sessionId: z.string().min(1), checkout: z.enum(["current", "primary"]) }).strict(),
      output: result(worktreeSessionSchema),
    },
    create: {
      input: z.object({ sessionId: z.string().min(1), branch: z.string().min(1), base: z.string().min(1) }).strict(),
      output: result(worktreeSessionSchema),
    },
    move: {
      input: z.object({ sessionId: z.string().min(1), branch: z.string().min(1), base: z.string().min(1) }).strict(),
      output: result(worktreeSessionSchema),
    },
    retry: {
      input: z.object({ sessionId: z.string().min(1) }).strict(),
      output: result(worktreeSessionSchema),
    },
  },
});

export type WorktreePushIdentity = z.infer<typeof worktreePushIdentitySchema>;
export type WorktreePushInspection = z.infer<typeof worktreePushInspectionSchema>;
export type WorktreePushValue = z.infer<typeof worktreePushValueSchema>;
export type WorktreeIdentity = z.infer<typeof worktreeIdentitySchema>;
export type WorktreeInspection = z.infer<typeof worktreeInspectionSchema>;
export type WorktreeContext = z.infer<typeof worktreeContextSchema>;
export type WorktreeErrorCode = z.infer<typeof worktreeErrorCodeSchema>;
export type WorktreeResult<T> = { ok: true; value: T } | { ok: false; error: { code: WorktreeErrorCode; message: string } };
