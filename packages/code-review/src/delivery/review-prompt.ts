type CommentContext = { path: string; line: number; excerpt: string; body: string };
type ReviewPrompt =
  | { kind: "diff"; comparison: string; comments: (CommentContext & { side: "old" | "new"; baseCommit: string })[] }
  | { kind: "file"; source: string; comments: (CommentContext & { contentSha256: string })[] };

export interface ReviewSubmission {
  text: string;
  hiddenContext: string;
}

function escapeMarkdown(line: string): string {
  return line
    .replace(/[\\`*_~<>\[\]&#$|]/g, "\\$&")
    .replace(/^( *)([-+=]{1,}(?=\s|$)|\d{1,9}[.)](?=\s|$))/, (_, spaces: string, marker: string) =>
      spaces + marker.replace(/[-+=.)]/g, "\\$&"))
    .replace(/^[\t ]+/, indent => indent.replace(/ /g, "&#32;").replace(/\t/g, "&#9;"));
}

// The visible part is ordinary chat Markdown. Exact anchor context travels
// separately, including the original feedback to disambiguate equal filenames.
export function formatReviewPrompt(review: ReviewPrompt): ReviewSubmission {
  const groups = new Map<string, string[]>();
  for (const { path, body } of review.comments) {
    const group = groups.get(path);
    if (group) group.push(body);
    else groups.set(path, [body]);
  }

  const text = Array.from(groups, ([path, comments]) => {
    const filename = path.slice(path.lastIndexOf("/") + 1).replace(/[\r\n]/g, " ");
    const quotes = comments.map(body => body.split(/\r\n|\r|\n/).map(line => "> " + escapeMarkdown(line)).join("\n"));
    return [`#### **${escapeMarkdown(filename)}**`, ...quotes].join("\n\n");
  }).join("\n\n");

  return {
    text,
    hiddenContext: "Please address the review feedback in the accompanying user message. Exact review anchors:\n\n" + JSON.stringify(review, null, 2),
  };
}
