// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ChangeVolume } from "../ChangeVolume.js";

afterEach(cleanup);

it("uses the same file scale for differently sized changes",()=>{
  const view=render(<ChangeVolume added={84} removed={26} max={132}/>);
  const parts=view.container.querySelector("[data-change-volume]")!.children;

  expect(parseFloat((parts[0] as HTMLElement).style.width)).toBeCloseTo(100*84/132);
  expect(parseFloat((parts[1] as HTMLElement).style.width)).toBeCloseTo(100*26/132);
});

it("caps folder totals without distorting the addition/deletion ratio",()=>{
  const view=render(<ChangeVolume added={300} removed={100} max={132}/>);
  const parts=view.container.querySelector("[data-change-volume]")!.children;

  expect((parts[0] as HTMLElement).style.width).toBe("75%");
  expect((parts[1] as HTMLElement).style.width).toBe("25%");
});

it("keeps zero-line metadata changes empty without invalid widths",()=>{
  const view=render(<ChangeVolume added={0} removed={0} max={0}/>);
  const parts=view.container.querySelector("[data-change-volume]")!.children;

  expect((parts[0] as HTMLElement).style.width).toBe("0%");
  expect((parts[1] as HTMLElement).style.width).toBe("0%");
});
