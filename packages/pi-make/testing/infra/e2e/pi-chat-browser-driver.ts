import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { rmdirSync } from "node:fs";
import { type ExtensionFactory } from "@earendil-works/pi-coding-agent";
import { AddressInfo } from "node:net";
import { expect, type Locator, type Page } from "@playwright/test";
import { createPiServer, type DiscoverHostPlugins, type PiServer, type RestartService } from "@manuelselch/pi-server";
import { TestWorld } from "../pi-chat/test-world.js";
import { BrowserBrowserDriver } from "./browser-browser-driver.js";
import { BrowserChatDriver } from "./browser-chat-driver.js";
import { BrowserHomeDriver } from "./browser-home-driver.js";
import { BrowserSessionsDriver } from "./browser-sessions-driver.js";
import { BrowserSkillsDriver } from "./browser-skills-driver.js";
import { BrowserInboxDriver } from "./browser-inbox-driver.js";
import { BrowserProjectsDriver } from "./browser-projects-driver.js";
import { BrowserSettingsDriver } from "./browser-settings-driver.js";
import { QuickOpenFolderPathDriver } from "./quick-open-folder-path-driver.js";
import { BrowserPromptsDriver } from "./browser-prompts-driver.js";
import { BrowserFocusDriver } from "./browser-focus-driver.js";
import { BrowserThemeDriver } from "./browser-theme-driver.js";
import { BrowserWidgetsDriver } from "./browser-widgets-driver.js";
import { BrowserExtensionsDriver } from "./browser-extensions-driver.js";
import { WidgetExtensionFixture } from "../pi-chat/fixtures/widget-extension-fixture.js";
import { pluginCatalog } from "../../../src/generated/plugin-catalog-host.js";
import { BrowserFilesDriver } from "./browser-files-driver.js";
import { createAttachmentsPlugin, UploadStore, attachmentsContract } from "@manuelselch/pi-plugin-attachments/host";
import type { ServerPluginServices } from "@manuelselch/pi-server";
import { BrowserAttachmentsDriver } from "./browser-attachments-driver.js";
import { BrowserDiffDriver } from "./browser-diff-driver.js";
import { BrowserPanelDriver } from "./browser-panel-driver.js";
import { BrowserPreviewDriver } from "./browser-preview-driver.js";
import { BrowserKaneoDriver } from "./browser-kaneo-driver.js";
import { KaneoHttpFixture } from "../pi-chat/fixtures/kaneo-http-fixture.js";
import { createKaneoPlugin, kaneoContract } from "@manuelselch/pi-plugin-kaneo/host";
import { BrowserTerminalDriver } from "./browser-terminal-driver.js";
import type { PluginRebuildFixture } from "./plugin-rebuild-fixture.js";

/** Visible-browser application driver. Playwright types and selectors stay behind this API. */
export class PiChatBrowserDriver {
  readonly attachments: BrowserAttachmentsDriver;
  readonly browser: BrowserBrowserDriver;
  readonly changes: BrowserDiffDriver;
  readonly files: BrowserFilesDriver;
  readonly panel: BrowserPanelDriver;
  readonly preview: BrowserPreviewDriver;
  readonly kaneo: BrowserKaneoDriver;
  readonly terminal: BrowserTerminalDriver;
  readonly theme: BrowserThemeDriver;
  readonly chat: BrowserChatDriver;
  readonly home: BrowserHomeDriver;
  readonly sessions: BrowserSessionsDriver;
  readonly skills: BrowserSkillsDriver;
  readonly projects: BrowserProjectsDriver;
  readonly inbox: BrowserInboxDriver;
  readonly settings: BrowserSettingsDriver;
  readonly quickOpen: QuickOpenFolderPathDriver;
  readonly focus: BrowserFocusDriver;
  readonly prompts: BrowserPromptsDriver;
  readonly widgets: BrowserWidgetsDriver;
  readonly extensions: BrowserExtensionsDriver;
  private readonly composer: Locator;
  private disposed?: Promise<void>;

  private constructor(
    private readonly page: Page,
    private readonly world: TestWorld,
    widgetFixture: WidgetExtensionFixture,
    kaneoFixture: KaneoHttpFixture,
    prepareKaneo: () => Promise<void>,
    private readonly cleanup: () => Promise<void>,
    private readonly restartBackendService: () => Promise<void>,
  ) {
    this.composer = page.getByRole("textbox", { name: "Message Pi" });
    this.attachments = new BrowserAttachmentsDriver(page);
    this.browser = new BrowserBrowserDriver(page);
    this.changes = new BrowserDiffDriver(page,world.projectPath);
    this.files = new BrowserFilesDriver(page,world.projectPath);
    this.panel = new BrowserPanelDriver(page);
    this.preview = new BrowserPreviewDriver(page);
    this.kaneo = new BrowserKaneoDriver(page, kaneoFixture, prepareKaneo);
    this.terminal = new BrowserTerminalDriver(page, world);
    this.theme = new BrowserThemeDriver(page);
    this.chat = new BrowserChatDriver(page, this.composer);
    this.home = new BrowserHomeDriver(page);
    this.sessions = new BrowserSessionsDriver(page, world);
    this.skills = new BrowserSkillsDriver(page, this.composer);
    this.projects = new BrowserProjectsDriver(page, world);
    this.inbox = new BrowserInboxDriver(page, world);
    this.settings = new BrowserSettingsDriver(page);
    this.quickOpen = new QuickOpenFolderPathDriver(page, world);
    this.focus = new BrowserFocusDriver(page, this.composer, world);
    this.prompts = new BrowserPromptsDriver(page);
    this.extensions = new BrowserExtensionsDriver(widgetFixture);
    this.widgets = new BrowserWidgetsDriver(page, this.extensions);
  }

  static async start(page: Page, options: { extensions?: readonly ExtensionFactory[]; restart?: RestartService; projectName?: string; repositoryName?: string; projectBranch?: string; linkedWorktree?: boolean; probeThemeReconnect?: boolean; storedPreferences?: Record<string, boolean>; discoverPlugins?: DiscoverHostPlugins; pluginRebuild?: PluginRebuildFixture } = {}): Promise<PiChatBrowserDriver> {
    const widgetFixture = new WidgetExtensionFixture();
    const world = new TestWorld([...(options.extensions ?? []), widgetFixture.extension], true, options.projectName);
    const kaneoFixture = new KaneoHttpFixture();
    let server: PiServer | undefined;
    try {
      if (options.linkedWorktree && (!options.projectName || !options.projectBranch || !options.repositoryName)) throw new Error("Linked fixtures require an isolated checkout name, repository name and branch");
      if (options.repositoryName && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(options.repositoryName) || options.repositoryName === options.projectName)) throw new Error("Fixture repository name must be a safe directory name distinct from the checkout");
      if (options.projectBranch) {
        const repository = options.linkedWorktree ? resolve(world.projectPath, "..", options.repositoryName!) : world.projectPath;
        execFileSync("git", ["init", "--initial-branch", options.linkedWorktree ? "main" : options.projectBranch, repository], { stdio: "ignore" });
        execFileSync("git", ["-C", repository, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "--allow-empty", "-m", "Fixture"], { stdio: "ignore" });
        if (options.linkedWorktree) {
          rmdirSync(world.projectPath); // Empty, test-owned directory; never remove recursively.
          execFileSync("git", ["-C", repository, "worktree", "add", "-b", options.projectBranch, world.projectPath], { stdio: "ignore" });
        }
      }
      const rebuildPair = await options.pluginRebuild?.prepare(world);
      const createServer = async () => {
        const server = await createPiServer({
          staticDirectory: resolve("dist/web"), runtimeFactory: managedTools => world.withManagedSessionTools(managedTools), restart: options.restart,
          pluginCatalog: pluginCatalog.map(entry => entry.id === "attachments" ? { ...entry, load: async () => ({ createPlugin(services: ServerPluginServices) {
            const attachments = createAttachmentsPlugin(services, new UploadStore(join(world.projectPath, ".attachment-uploads")));
            return { plugin: attachments.plugin, rpcContracts: [attachmentsContract], resolveAttachments: attachments.resolve };
          } }) } : entry.id === "kaneo" ? { ...entry, load: async () => ({ createPlugin(services: ServerPluginServices) {
            return { plugin: createKaneoPlugin(services, { apiUrl: kaneoFixture.apiUrl, apiKey: kaneoFixture.apiKey, storageFile: world.ownedStorageFile("kaneo-mappings.json") }), rpcContracts: [kaneoContract] };
          } }) } : entry.id === "token-usage" && rebuildPair ? { ...entry, rebuildPair } : entry),
          discoverPlugins: options.discoverPlugins,
          pluginPreferencesFile: join(world.projectPath, ".pi-chat", "plugins.json"),
          catalogue: {
            lister: { listAll: () => world.listSessions() },
            sessionsDirectory: world.sessionDir,
            metadataFile: join(world.projectPath, ".pi-chat", "projects.json"),
          },
        });
        options.pluginRebuild?.install(server.httpServer);
        return server;
      };
      server = await createServer();
      const listen = (port: number) => new Promise<void>((resolveListen, reject) => {
        server!.httpServer.once("error", reject);
        server!.httpServer.listen(port, "127.0.0.1", () => {
          server!.httpServer.off("error", reject);
          resolveListen();
        });
      });
      await listen(0);
      const port = (server.httpServer.address() as AddressInfo).port;
      const driver = new PiChatBrowserDriver(page, world, widgetFixture, kaneoFixture, async () => {
        if (kaneoFixture.started) return;
        await kaneoFixture.start();
        await driver.restartBackend();
      }, async () => {
        world.resumeCatalogueScans();
        try { await server!.close(); }
        finally {
          try { await kaneoFixture.dispose(); }
          finally { await options.pluginRebuild?.dispose(); await world.dispose(); }
        }
      }, async () => {
        await server!.close();
        server = await createServer();
        await listen(port);
      });
      if (options.storedPreferences) {
        await page.addInitScript((preferences: Record<string, boolean>) => {
          for (const [key, value] of Object.entries(preferences))
            if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(value));
        }, options.storedPreferences);
      }
      if (options.probeThemeReconnect) await driver.theme.prepareReconnectProbe();
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
      await driver.home.shouldBeVisible();
      return driver;
    } catch (error) {
      await server?.close().catch(() => undefined);
      await kaneoFixture.dispose().catch(() => undefined);
      await options.pluginRebuild?.dispose().catch(() => undefined);
      await world.dispose().catch(() => undefined);
      throw error;
    }
  }

  async restartBackend(): Promise<void> {
    await this.sessions.rememberSavedSessions();
    await this.restartBackendService();
    await this.inbox.reload();
    await this.inbox.shouldShowHome();
  }

  async waitUntilReady(): Promise<void> {
    await expect(this.composer).toBeVisible();
    await expect(this.composer).toBeEnabled();
  }

  dispose(): Promise<void> {
    return this.disposed ??= (async () => {
      try { await this.preview.dispose(); }
      finally { await this.cleanup(); }
    })();
  }
}
