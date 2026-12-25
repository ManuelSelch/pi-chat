import { expect, it } from "vitest";
import { formatReviewPrompt, readReviewDisplay } from "../review-prompt.js";

it("groups comments by full path in first-seen order and preserves literal multiline feedback", () => {
  const comment = { line: 42, side: "old" as const, baseCommit: "base", excerpt: "private excerpt" };
  const multiline = 'First line\n\n> keep this literal\n"}';
  const text = formatReviewPrompt({
    kind: "diff",
    comparison: "refs/heads/main",
    comments: [
      { ...comment, path: "src/main.ts", body: multiline },
      { ...comment, path: "test/main.ts", body: "Second file" },
      { ...comment, path: "src/main.ts", body: "Another comment" },
    ],
  });

  expect(readReviewDisplay(text)).toEqual({
    kind: "diff",
    files: [
      { path: "src/main.ts", filename: "main.ts", comments: [multiline, "Another comment"] },
      { path: "test/main.ts", filename: "main.ts", comments: ["Second file"] },
    ],
  });
});

it("leaves ordinary messages and invalid or unknown review formats alone", () => {
  const header = "Please address these code review comments.\n\n";
  const review = formatReviewPrompt({
    kind: "file", source: "working tree",
    comments: [{ path: "src/main.ts", line: 1, contentSha256: "hash", excerpt: "code", body: "Review this" }],
  });

  expect(readReviewDisplay("A normal user message")).toBeNull();
  expect(readReviewDisplay(header + "not JSON")).toBeNull();
  expect(readReviewDisplay(review.replace('"reviewVersion": 1', '"reviewVersion": 2'))).toBeNull();
  expect(readReviewDisplay(review.replace('"line": 1', '"line": 0'))).toBeNull();
  expect(readReviewDisplay(review)?.files[0]?.comments).toEqual(["Review this"]);
});
