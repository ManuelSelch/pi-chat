import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

let app: PiChatBrowserDriver;
const reply = "The transcript remains readable above the queue.";
const longPrompt = [
  ...Array.from({ length: 30 }, (_, index) => `Instruction ${index + 1}: preserve full text and message order.`),
  "x".repeat(300),
  "Final instruction.",
].join("\n");

test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, {});
  await app.sessions.create({ responses: [
    { prompt: "Hello", reply },
    { prompt: "Start working", reply: "Held response.", hold: true },
  ] });
  await app.chat.sendPrompt("Hello");
  await app.chat.shouldShowAssistantReply(reply);
  await app.chat.shouldBeIdle();
  await app.chat.sendPrompt("Start working");
  await app.chat.shouldBeSteering();
});

test.afterEach(async () => { await app.dispose(); });

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 600 }]) {
  test(`long steering stays bounded and scrolls independently at ${viewport.width}x${viewport.height}`, async () => {
    await app.projects.close();
    await app.browser.setViewport(viewport.width, viewport.height);

    await app.chat.sendPrompt(longPrompt);
    await app.chat.sendPrompt("Keep order");
    await app.chat.sendPrompt("Keep order");

    await app.chat.shouldHaveQueuedSteering([longPrompt, "Keep order", "Keep order"]);
    await app.chat.shouldHaveBoundedSteering();
    await app.chat.shouldShowLatestReplyInViewport(reply);

    await app.chat.scrollQueuedSteering();

    await app.chat.shouldHaveScrolledSteeringWithoutMovingTranscript();
    await app.chat.shouldShowSteeringHeadingAndComposer();
  });
}

test("short steering queues fit their contents without forced height", async () => {
  await app.chat.sendPrompt("Keep shortcuts");
  await app.chat.sendPrompt("Keep shortcuts");

  await app.chat.shouldHaveQueuedSteering(["Keep shortcuts", "Keep shortcuts"]);
  await app.chat.shouldHaveContentSizedSteering();
  await app.chat.shouldShowLatestReplyInViewport(reply);
});
