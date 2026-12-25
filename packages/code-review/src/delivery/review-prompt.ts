type CommentContext = { path: string; line: number; excerpt: string; body: string };
type ReviewPrompt =
  | { kind: "diff"; comparison: string; comments: (CommentContext & { side: "old" | "new"; baseCommit: string })[] }
  | { kind: "file"; source: string; comments: (CommentContext & { contentSha256: string })[] };

const prefix = "Please address these code review comments.\n\n";

// One self-contained user message: Pi sees the exact anchors, and the transcript
// can rebuild its compact display from the same message after a reload.
export function formatReviewPrompt(review: ReviewPrompt): string {
  return prefix + JSON.stringify({ reviewVersion: 1, ...review }, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type ReviewDisplay = {
  kind: "diff" | "file";
  files: { path: string; filename: string; comments: string[] }[];
};

export function readReviewDisplay(text: string): ReviewDisplay | null {
  if (!text.startsWith(prefix)) return null;
  let review: unknown;
  try {
    review = JSON.parse(text.slice(prefix.length));
  } catch {
    return null;
  }
  if (!isRecord(review) || review.reviewVersion !== 1 || (review.kind !== "diff" && review.kind !== "file")) return null;
  if (!Array.isArray(review.comments) || review.comments.length === 0) return null;
  if (review.kind === "diff" ? typeof review.comparison !== "string" : typeof review.source !== "string") return null;

  const groups = new Map<string, string[]>();
  for (const comment of review.comments as unknown[]) {
    if (!isRecord(comment) || typeof comment.path !== "string" || !comment.path || comment.path.endsWith("/") ||
        typeof comment.body !== "string" || typeof comment.excerpt !== "string" ||
        typeof comment.line !== "number" || !Number.isInteger(comment.line) || comment.line < 1) return null;
    if (review.kind === "diff"
      ? typeof comment.baseCommit !== "string" || (comment.side !== "old" && comment.side !== "new")
      : typeof comment.contentSha256 !== "string") return null;

    const comments = groups.get(comment.path);
    if (comments) comments.push(comment.body);
    else groups.set(comment.path, [comment.body]);
  }

  return {
    kind: review.kind,
    files: Array.from(groups, ([path, comments]) => ({
      path,
      filename: path.slice(path.lastIndexOf("/") + 1),
      comments,
    })),
  };
}
