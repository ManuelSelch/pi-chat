import { expect, test } from "vitest";
import { browserPlugin, browserUI } from "../index.js";

test("contributes transcript-only preview tabs without a fixed root", () => {
  expect(browserPlugin.id).toBe("browser");
  expect(browserPlugin.web()).toBe(browserUI);

  const contribution = browserUI.contributions[0]!;
  expect(contribution).toMatchObject({ id: "browser.preview", placement: "side-panel", tabOnly: true, keepMounted: true });
  expect(contribution.available({ view: "home" })).toBe(false);
  expect(contribution.available({ view: "transcript" })).toBe(true);
  expect(typeof contribution.useTabs).toBe("function");
  expect(browserUI.widgetLinkActions[0]?.id).toBe("browser.open-widget-link");
});
