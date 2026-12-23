/** Only DOM text selected in the mounted file content is visible to Files See. */
export function readFileSelection(view: HTMLElement): string {
  const selection = view.ownerDocument.getSelection();
  if (!view.isConnected || !selection || selection.isCollapsed || selection.rangeCount !== 1) return "";
  const visible = (element: Element) => !element.closest("[hidden], [inert], [aria-hidden=true]");
  const content = [...view.querySelectorAll<HTMLElement>("[data-files-selection]")].filter(visible);
  const shadowRoots = [...view.querySelectorAll("diffs-container")].filter(visible).flatMap(element => element.shadowRoot ?? []);
  const [picked] = selection.getComposedRanges?.({ shadowRoots }) ?? [selection.getRangeAt(0)];
  if (!picked) return "";

  const surfaces = [...content, ...shadowRoots.flatMap(root => Array.from(root.querySelectorAll("[data-code]")))];
  const surface = surfaces.find(element => element.contains(picked.startContainer) && element.contains(picked.endContainer));
  if (!surface) return "";
  const range = view.ownerDocument.createRange();
  range.setStart(picked.startContainer, picked.startOffset);
  range.setEnd(picked.endContainer, picked.endOffset);
  if ([...surface.querySelectorAll("[data-line-annotation], button, input, textarea, [contenteditable]")].some(node => range.intersectsNode(node))) return "";
  return selection.toString();
}
