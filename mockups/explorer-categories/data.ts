export const files: Record<string,string> = {
  "package.json": '{\n  "name": "review-helpers",\n  "type": "module"\n}\n',
  "tsconfig.json": '{\n  "compilerOptions": { "strict": true }\n}\n',
  "src/review/__tests__/send-review.test.ts": 'import { it, expect } from "vitest";\n\nit("captures the destination session", () => {\n  expect(destination).toBe(sessionId);\n});\n',
  "src/review/format-comments.ts": 'export function formatComments(comments: ReviewComment[]) {\n  return comments.map(comment => comment.path + ":" + comment.line).join("\\n");\n}\n',
  "tests/e2e/review.spec.ts": 'test("retains drafts when switching files", async () => {\n  await review.addComment("Keep validation");\n  await review.switchFile("README.md");\n  await review.shouldRetainDraft();\n});\n',
  "tests/send-review.test.ts": `import { describe, it, expect } from "vitest";

// Example test file for the explorer mockup.
describe("sendReview", () => {
  it("keeps comments until delivery is confirmed", () => {
    expect(pendingComments).toHaveLength(1);
  });
});
`,
  "docs/review.md": `# Review comments

Comments stay attached to their source file and line.
Send the batch once your review is ready.
`,
  ".gitignore": "dist/\nnode_modules/\n",
  ".env.example": "PORT=3000\n",
  "dist/client.js": "// Generated output, ignored by Git.\nexport {};\n",
  "src/review/send-review.ts": `import type { AgentClient } from "../client";

export async function sendReview(
  client: AgentClient,
  sessionId: string,
  comments: ReviewComment[],
) {
  const message = formatComments(comments);
  const destination = sessionId;

  await client.prompt(destination, message);

  // Only clear drafts once delivery is confirmed.
  await waitForMessageEcho(client, destination, message);
}

function formatComments(comments: ReviewComment[]) {
  return comments.map(comment => [
    comment.path + ":" + comment.line,
    "> " + comment.excerpt,
    comment.body,
  ].join("\\n")).join("\\n\\n");
}

interface ReviewComment {
  path: string;
  line: number;
  excerpt: string;
  body: string;
}
`,
  "src/client.ts": `export interface AgentClient {
  prompt(sessionId: string, message: string): Promise<void>;
}

export async function waitForMessageEcho(
  client: AgentClient,
  sessionId: string,
  message: string,
) {
  // Subscribe to the originating session.
  // Transport acceptance alone is not delivery.
  return waitForConfirmedMessage(client, sessionId, message);
}
`,
  "README.md": `# Review helpers

Keep quick code discussions alongside the agent.

## Sending comments

- Capture the destination session.
- Include file paths, line numbers and excerpts.
- Retain drafts until delivery is confirmed.
- Never retry automatically.
`
};
