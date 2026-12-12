import { expect, test } from "vitest";
import type { KaneoStatusOption } from "../../../contract.js";
import { nextStatuses } from "../next-status.js";

test("quick advance never skips a missing stage or guesses between final columns", () => {
  const review: KaneoStatusOption = { statusId: "in-review", status: "In review", name: "In review" };
  const shipped: KaneoStatusOption = { statusId: "shipped", status: "Done", name: "Shipped" };
  const signedOff: KaneoStatusOption = { statusId: "signed-off", status: "Done", name: "Signed off" };
  const done: KaneoStatusOption = { statusId: "done", status: "Done", name: "Done" };

  expect(nextStatuses([review, shipped])).toEqual({ "In progress": review, "In review": shipped });
  expect(nextStatuses([review, shipped, signedOff])).toEqual({ "In progress": review });
  expect(nextStatuses([shipped, done])).toEqual({ "In review": done });
});
