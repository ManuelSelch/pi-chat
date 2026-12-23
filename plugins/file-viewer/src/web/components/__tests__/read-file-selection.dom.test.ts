// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { readFileSelection } from "../read-file-selection.js";

let view: HTMLElement;
function select(start: string, end = start) {
  const from = document.getElementById(start)!.firstChild!;
  const to = document.getElementById(end)!.firstChild!;
  const range = document.createRange();
  range.setStart(from, 0);
  range.setEnd(to, to.textContent!.length);
  const selection = document.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}
beforeEach(() => {
  document.body.innerHTML = `<section id="view"><div data-files-selection>
    <span id="first" data-target-line>Visible file text</span><button id="comment">Comment action</button><span id="last">Other file text</span>
    </div><div inert><span id="hidden" data-files-selection>Inactive source</span></div></section><span id="chat">Unrelated chat text</span>`;
  view = document.getElementById("view")!;
});
afterEach(() => {
  document.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
});

it("returns the selected file text, not the whole rendered file or an automatic highlight", () => {
  expect(readFileSelection(view)).toBe("");
  select("first");
  expect(readFileSelection(view)).toBe("Visible file text");
});

it.each([["chat", "chat"], ["first", "chat"], ["hidden", "hidden"], ["first", "last"]])(
  "rejects selections involving inactive or non-file text (%s to %s)", (start, end) => {
    select(start, end);
    expect(readFileSelection(view)).toBe("");
  },
);
