import { expect, it } from "vitest";
import { formatReviewPrompt } from "../review-prompt.js";

it("groups quoted feedback by path and keeps exact anchors out of the visible Markdown", () => {
  const comment = { line: 42, side: "old" as const, baseCommit: "base", excerpt: "private excerpt" };
  const multiline = "First line\n\n> keep this literal";
  const review = {
    kind: "diff" as const,
    comparison: "refs/heads/main",
    comments: [
      { ...comment, path: "src/main.ts", body: multiline },
      { ...comment, path: "test/main.ts", body: "Second file" },
      { ...comment, path: "src/main.ts", body: "Another comment" },
    ],
  };

  const result = formatReviewPrompt(review);

  expect(result.text).toBe([
    "#### **main.ts**", "> First line\n> \n> \\> keep this literal", "> Another comment",
    "#### **main.ts**", "> Second file",
  ].join("\n\n"));
  expect(JSON.parse(result.hiddenContext.split("\n\n")[1]!)).toEqual(review);
});

it("quotes Markdown punctuation and indentation as literal feedback", () => {
  const result = formatReviewPrompt({
    kind: "file", source: "working tree",
    comments: [{
      path: "src/main[1].ts", line: 1, contentSha256: "hash", excerpt: "code",
      body: "1. keep this numbered text\n    indented\n*literal*",
    }],
  });

  expect(result.text).toBe("#### **main\\[1\\].ts**\n\n> 1\\. keep this numbered text\n> &#32;&#32;&#32;&#32;indented\n> \\*literal\\*");
});
