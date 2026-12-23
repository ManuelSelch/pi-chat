export function fileLineCount(content: string): number {
  let count = 0;
  for (let index = content.indexOf("\n"); index !== -1; index = content.indexOf("\n", index + 1)) ++count;
  return Math.max(1, count + Number(content.length > 0 && !content.endsWith("\n")));
}
