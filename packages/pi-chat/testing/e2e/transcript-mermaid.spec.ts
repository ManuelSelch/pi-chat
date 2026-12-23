import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

let app: PiChatBrowserDriver;
const asset = "https://diagram-assets.example/fixture.svg";
const assetNode = `A@{ img: "${asset}", label: "Example" }`;
const brokenNode = "A[Broken label";
const fence = (source: string) => `\`\`\`mermaid\nflowchart TD\n${source}\n\`\`\``;
const latest = "End of diagram reply.";

test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, {});
  await app.inbox.create({ responses: [{
    prompt: "Draw the flow",
    reply: [
      ...Array.from({ length: 25 }, (_, index) => `Context paragraph ${index + 1}.`),
      fence('A[Start] --> B[Finish]\nclick A "https://example.com/read-more"'),
      fence(brokenNode),
      fence(assetNode),
      latest,
    ].join("\n\n"),
  }] });
});

test.afterEach(async () => { await app.dispose(); });

test("settled Mermaid diagrams render locally in either theme and preserve invalid or asset-bearing source", async () => {
  await app.theme.setSystemAppearance("dark");
  const assetRequests = await app.chat.captureDiagramAssetRequests(asset);
  await app.chat.sendPrompt("Draw the flow");
  await app.chat.shouldBeIdle();

  await app.theme.shouldFollowSystemAppearance("dark");
  await app.chat.shouldShowMermaidDiagram();
  await app.chat.shouldShowFlatMermaidNodes("#ffffff");
  await app.chat.shouldShowMermaidSource(brokenNode);
  await app.chat.shouldShowMermaidSource(assetNode);
  await app.chat.shouldShowLatestReplyInViewport(latest);

  await app.theme.setSystemAppearance("light");
  await app.theme.shouldFollowSystemAppearance("light");
  await app.chat.shouldShowMermaidDiagram();
  await app.chat.shouldShowFlatMermaidNodes("#252731");
  await app.chat.shouldShowLatestReplyInViewport(latest);
  assetRequests.shouldNotLoad();
});
