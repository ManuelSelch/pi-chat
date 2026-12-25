import { Paper, Text } from "@mantine/core";
import type { ReviewFile } from "./examples";

function FileComments({ file }: { file: ReviewFile }) {
  const filename = file.path.slice(file.path.lastIndexOf("/") + 1);
  return (
    <section className="review-file" data-element="File comment group">
      <Text component="h2" size="sm" fw={650} className="review-filename">{filename}</Text>
      <ul className="review-comments">
        {file.comments.map((comment, index) => (
          <li key={index} data-element="Line comment">
            <blockquote className="review-feedback">
              <Text component="p" size="sm">{comment.body}</Text>
            </blockquote>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ReviewMessage({ kind, files }: { kind: "diff" | "file"; files: ReviewFile[] }) {
  return (
    <Paper component="article" aria-label={kind === "diff" ? "Diff review" : "File review"} className="review-message" radius="lg" data-element="Review chat message">
      {files.map(file => <FileComments key={file.path} file={file} />)}
    </Paper>
  );
}
