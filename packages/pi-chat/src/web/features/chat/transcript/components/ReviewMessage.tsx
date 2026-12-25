import { Text } from "@mantine/core";
import type { ReviewDisplay } from "@manuelselch/pi-code-review/review-prompt";

export function ReviewMessage({ review }: { review: ReviewDisplay }) {
  return (
    <div role="group" aria-label={review.kind === "diff" ? "Diff review" : "File review"} className="review-transcript">
      {review.files.map(file => (
        <section key={file.path}>
          <Text component="h2" size="sm" fw={650}>{file.filename}</Text>
          <ul className="review-transcript-comments">
            {file.comments.map((body, index) => (
              <li key={index}>
                <blockquote><Text component="p" size="sm">{body}</Text></blockquote>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
