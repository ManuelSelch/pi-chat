import { expect, test } from "vitest";
import { browserPlugin, browserUI } from "../index.js";

test("contributes a browser-only preview tab in transcript views", () => {
  expect(browserPlugin.id).toBe("browser");
  expect(browserPlugin.web()).toBe(browserUI);
  expect(browserPlugin).not.toHaveProperty("host");
  expect(browserPlugin).not.toHaveProperty("provides");
  const contribution = browserUI.contributions[0]!;
  expect(contribution).toMatchObject({ id: "browser.preview", label: "Browser", placement: "side-panel" });
  expect(contribution.available({ view: "home" })).toBe(false);
  expect(contribution.available({ view: "transcript" })).toBe(true);
  expect(contribution.Icon()).toBeTruthy();
  expect(typeof contribution.Header).toBe("function");
});
