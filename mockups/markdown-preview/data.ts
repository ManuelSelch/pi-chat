const fence = '```';
const before = `# Review workflow

Review changes before sending feedback to your agent.

## Open a comparison

Choose a branch to compare with your working tree. Read the diff and add comments to individual lines.

| View | Purpose |
| --- | --- |
| Diff | Inspect source changes |
| Files | Browse project files |

## Configuration

${fence}typescript
const review = {
  base: "main",
  view: "diff",
};

await openReview(review);
${fence}

## Flow

${fence}mermaid
flowchart LR
  A[Open changes] --> B[Read diff]
  B --> C[Send feedback]
${fence}

- [x] Choose a comparison
- [ ] Send feedback
`;
const after = before
  .replace('Review changes before sending feedback to your agent.', 'Review source changes and preview documentation before sending feedback to your agent.')
  .replace('Read the diff and add comments to individual lines.', 'Switch between **Diff** and **Preview**. Preview shows the complete document for the selected revision; line comments stay in Diff.')
  .replace('| Files | Browse project files |', '| Preview | Read the rendered document |')
  .replace('  view: "diff",', '  view: "preview",\n  revision: "after",')
  .replace('  B --> C[Send feedback]', '  B --> C{Markdown?}\n  C -->|Yes| D[Preview document]\n  C -->|No| E[Add comments]\n  D --> E\n  E --> F[Send feedback]')
  .replace('- [ ] Send feedback', '- [x] Preview the documentation\n- [ ] Send feedback');

export const files = [
  { path: 'docs/review.md', status: 'M', before, after },
  { path: 'docs/quickstart.md', status: 'A', before: null, after: `# Quickstart\n\nOpen **Changes**, select a comparison, and review your files.\n\n## Your first review\n\n1. Read the diff.\n2. Preview Markdown documents.\n3. Return to Diff to leave line comments.\n\n${fence}bash\ngit switch -c docs/review-workflow\n${fence}\n` },
  { path: 'docs/legacy.md', status: 'D', before: '# Legacy workflow\n\nThis document has been replaced by the review guide.\n\nUse the command line to inspect each patch before sharing feedback.\n', after: null },
];

export type ReviewFile = typeof files[number];
export type DiffLine = { kind: 'same' | 'remove' | 'add'; text: string; old?: number; next?: number };
// Tiny mock-only line diff: adequate for these fixtures, not a production diff engine.
export function diffLines(file: ReviewFile): DiffLine[] {
  const a = file.before?.trimEnd().split('\n') ?? [];
  const b = file.after?.trimEnd().split('\n') ?? [];
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    table[i]![j] = a[i] === b[j] ? 1 + table[i + 1]![j + 1]! : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
  const lines: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      lines.push({ kind: 'same', text: a[i]!, old: ++i, next: ++j });
    } else if (i < a.length && (j === b.length || table[i + 1]![j]! >= table[i]![j + 1]!)) {
      lines.push({ kind: 'remove', text: a[i]!, old: ++i });
    } else {
      lines.push({ kind: 'add', text: b[j]!, next: ++j });
    }
  }
  return lines;
}
