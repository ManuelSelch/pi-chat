import { cp, mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { basename, join, resolve } from "node:path";
import { expect, type Page } from "@playwright/test";
import { createBundledRebuilds } from "../../../src/host/plugins/bundled-rebuild.js";
import { createPluginWebBuilds } from "../../../src/host/plugins/web-builds.js";
import { installInstanceRoute } from "../../../src/host/lifecycle/instance-route.js";
import type { TestWorld } from "../pi-chat/test-world.js";

/** A second checkout supplies Token Usage source; the server starts with the normal bundled artifacts. */
export class PluginRebuildFixture {
  private readonly web = createPluginWebBuilds();
  private readonly builds = createBundledRebuilds(this.web.build, { warn: (event, fields) => { console.warn(event, fields); } });
  private readonly workspace = "plugins/token-usage";
  private checkout?: string;
  private firstHost?: string;
  private firstPanel?: string;
  private firstEntry?: string;

  async prepare(world: TestWorld) {
    const root = resolve("../..");
    const checkout = world.createIndependentRepository("plugin-development");
    this.checkout = checkout;
    await mkdir(join(checkout, "plugins"));
    await cp(join(root, this.workspace), join(checkout, this.workspace), {
      recursive: true, filter: path => !["dist", "node_modules"].includes(basename(path)),
    });
    await Promise.all(["config", "scripts", "node_modules"].map(name => symlink(join(root, name), join(checkout, name), "dir")));
    this.firstHost = await readFile(this.path("src/host/index.ts"), "utf8");
    this.firstPanel = await readFile(this.path("src/activity/ui/ActivityPanel.tsx"), "utf8");
    this.firstEntry = await readFile(this.path("src/catalog/web.ts"), "utf8");
    return this.builds.hook(checkout, { id: "token-usage", web: true, workspace: this.workspace, specifier: "@manuelselch/pi-plugin-token-usage/catalog/host" });
  }

  install(server: Server) {
    this.web.install(server);
    installInstanceRoute(server);
  }

  async changeActivity() {
    const host = this.firstHost!.replace("createTokenUsageHost(),", `createTokenUsageHost(createSessionScanner(${JSON.stringify(this.checkout)})),`)
      .replace("value: aggregateActivity(index, keys, scope, input.range, clock())", "value: { ...aggregateActivity(index, keys, scope, input.range, clock()), sessionCount: 987 }");
    expect(host).toContain("sessionCount: 987");
    await writeFile(this.path("src/host/index.ts"), host);
    await writeFile(this.path("src/activity/ui/ActivityPanel.tsx"), this.firstPanel!.replace("Activity content", "Rebuilt Activity content"));
  }

  async breakBrowserActivation() {
    await writeFile(this.path("src/catalog/web.ts"), `throw new Error("Fixture browser activation failed");\n${this.firstEntry}`);
    const host = await readFile(this.path("src/host/index.ts"), "utf8");
    await writeFile(this.path("src/host/index.ts"), host.replace("sessionCount: 987", "sessionCount: 456"));
  }

  async shouldShowMatchingActivity(page: Page) {
    await expect(page.getByRole("region", { name: "Rebuilt Activity content", exact: true })).toBeVisible();
    await expect(page.getByLabel("Activity diagnostics").getByText("987 sessions", { exact: true })).toBeVisible();
  }

  async dispose() { await this.builds.close(); }
  private path(path: string) { return join(this.checkout!, this.workspace, path); }
}
