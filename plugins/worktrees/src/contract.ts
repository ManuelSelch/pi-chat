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
]);

export const worktreeContextSchema = z.object({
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
  version: 1,
  methods: {
    context: {
      input: z.object({ sessionId: z.string().min(1) }).strict(),
      output: result(worktreeContextSchema),
    },
    inspect: {
      input: z.object({ sessionId: z.string().min(1) }).strict(),
      output: result(worktreeInspectionSchema),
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

export type WorktreeIdentity = z.infer<typeof worktreeIdentitySchema>;
export type WorktreeInspection = z.infer<typeof worktreeInspectionSchema>;
export type WorktreeContext = z.infer<typeof worktreeContextSchema>;
export type WorktreeErrorCode = z.infer<typeof worktreeErrorCodeSchema>;
export type WorktreeResult<T> = { ok: true; value: T } | { ok: false; error: { code: WorktreeErrorCode; message: string } };
