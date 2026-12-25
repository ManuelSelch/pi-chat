import type { Locator, Page } from "@playwright/test";
import { beforeEach, expect, it, vi } from "vitest";
import { BrowserChatDriver } from "../../infra/e2e/browser-chat-driver.js";

let driver: BrowserChatDriver;
let evaluateTrace: ReturnType<typeof vi.fn>;
let disposeTrace: ReturnType<typeof vi.fn>;

beforeEach(() => {
  evaluateTrace = vi.fn().mockResolvedValue({ maxUpwardMovement: 0, maxDistance: 0, samples: 32 });
  disposeTrace = vi.fn();
  const page = {
    getByRole: () => ({ boundingBox: async () => ({ x: 0, width: 800 }) }),
    mouse: { move: vi.fn(), wheel: vi.fn() },
    evaluateHandle: async () => ({ evaluate: evaluateTrace, dispose: disposeTrace }),
    evaluate: async () => 0,
  } as unknown as Page;
  driver = new BrowserChatDriver(page, {} as Locator);
});

// The browser scenarios exercise trace collection itself against real layout.
// These tests ensure a trace containing flicker cannot pass the driver assertion.
it("accepts a pinned, non-reversing trace and disposes its recording", async () => {
  await driver.scrollFastToBottom();

  await driver.shouldStayAtBottomWithoutBouncing();

  expect(evaluateTrace).toHaveBeenCalledTimes(2);
  expect(disposeTrace).toHaveBeenCalledTimes(1);
});

it.each([
  { maxUpwardMovement: 31, maxDistance: 0, samples: 32 },
  { maxUpwardMovement: 0, maxDistance: 31, samples: 32 },
  { maxUpwardMovement: 0, maxDistance: 0, samples: 2 },
])("rejects an unstable or insufficient trace: %j", async (result) => {
  evaluateTrace.mockResolvedValueOnce(result);
  await driver.scrollFastToBottom();

  await expect(driver.shouldStayAtBottomWithoutBouncing()).rejects.toThrow();

  expect(disposeTrace).toHaveBeenCalledTimes(1);
});

it("rejects a stability assertion without a preceding scroll recording", async () => {
  await expect(driver.shouldStayAtBottomWithoutBouncing()).rejects.toThrow("Start a fast scroll");
});
