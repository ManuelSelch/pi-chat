import { files as sampleFiles } from "../file-viewer-polish/data";

export const linkedPath = "src/review/send-review.ts";
export const linkedLine = 11;
export const clientPath = "src/client.ts";
export const crowdedPaths = ["README.md", "docs/review.md", "tests/send-review.test.ts", clientPath];
const morePaths = [
  "src/client/connect.ts", "src/client/inbox.ts", "src/client/session.ts",
  "src/conversation/attachments.ts", "src/conversation/history.ts", "src/conversation/messages.ts",
  "src/review/comment-context.ts", "src/review/format-review-message.ts",
  "src/review/line-links.ts", "src/review/review-drafts.ts", "src/review/review-store.ts",
  "src/workspace/checkouts.ts", "src/workspace/files.ts", "src/workspace/preferences.ts",
  "tests/attachments.test.ts", "tests/client.test.ts", "tests/line-links.test.ts",
  "tests/review-drafts.test.ts", "tests/workspace.test.ts",
  "docs/development.md", "docs/file-navigation.md",
];
export const files = {
  ...Object.fromEntries(morePaths.map(path => [path, `// ${path}\n\nexport {};\n`])),
  ...sampleFiles,
};
export const paths = Object.keys(files);
export const fileName = (path: string) => path.split("/").at(-1) ?? path;
