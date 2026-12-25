import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const builder = resolve("desktop/lifecycle/infra/build.mjs");
let fixture;
beforeEach(() => { fixture = new BuildFixture(); });
afterEach(() => { fixture.dispose(); });

test("frontend rebuild stages checkout edits and leaves the live build alone", () => {
  fixture.editFrontend();
  fixture.shouldBuildUpdatedFrontend();
  fixture.shouldKeepLiveBuild();
});

test("frontend build failure leaves the live build alone", () => {
  fixture.breakFrontendBuild();
  fixture.shouldFailFrontendBuild();
  fixture.shouldKeepLiveBuild();
});

test("macOS asset publication swaps the bundle and preserves open pages' chunks", { skip: process.platform !== "darwin" }, () => {
  const check = join(fixture.root, "check");
  execFileSync("swiftc", [
    "-swift-version", "6",
    "desktop/lifecycle/infra/WebAssets.swift",
    "testing/desktop/lifecycle/infra/WebAssetsCheck.swift",
    "-o", check,
  ]);
  execFileSync(check);
});

class BuildFixture {
  root = mkdtempSync(join(tmpdir(), "pi-chat-web-build-"));
  checkout = join(this.root, "checkout");
  candidate = join(this.root, "candidate");
  live = join(this.root, "live");
  npm = join(this.root, "fake-npm.mjs");

  constructor() {
    mkdirSync(this.checkout);
    execFileSync("/usr/bin/git", ["init", "--quiet", this.checkout]);
    writeFileSync(join(this.checkout, "frontend.txt"), "original");
    execFileSync("/usr/bin/git", ["-C", this.checkout, "add", "frontend.txt"]);
    mkdirSync(join(this.live, "packages/pi-chat/dist/web"), { recursive: true });
    writeFileSync(join(this.live, "packages/pi-chat/dist/web/index.html"), "live frontend");
    mkdirSync(join(this.live, "packages/pi-chat/dist/host"));
    writeFileSync(join(this.live, "packages/pi-chat/dist/host/index.js"), "live backend");
  }

  editFrontend() { this.setupBuild("updated frontend"); }
  breakFrontendBuild() { this.setupBuild("broken"); }

  setupBuild(source) {
    writeFileSync(join(this.checkout, "frontend.txt"), source);
    writeFileSync(this.npm, `
      import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
      const args = process.argv.slice(2).join(" ");
      if (args === "exec --no -w pi-chat -- vite build") {
        const source = readFileSync("frontend.txt", "utf8");
        if (source === "broken") process.exit(2);
        mkdirSync("packages/pi-chat/dist/web/assets", { recursive: true });
        writeFileSync("packages/pi-chat/dist/web/index.html", source);
      } else if (args !== "run build:packages" && !args.startsWith("ci ")) process.exit(3);
    `);
  }

  build() {
    return spawnSync(process.execPath, [builder, this.checkout, this.candidate, this.npm, this.live, "--web-only"],
      { encoding: "utf8" });
  }

  shouldBuildUpdatedFrontend() {
    const result = this.build();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(join(this.candidate, "packages/pi-chat/dist/web/index.html"), "utf8"), "updated frontend");
  }

  shouldFailFrontendBuild() {
    const result = this.build();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /failed \(2\)/);
  }

  shouldKeepLiveBuild() {
    assert.equal(readFileSync(join(this.live, "packages/pi-chat/dist/web/index.html"), "utf8"), "live frontend");
    assert.equal(readFileSync(join(this.live, "packages/pi-chat/dist/host/index.js"), "utf8"), "live backend");
  }

  dispose() { rmSync(this.root, { recursive: true, force: true }); }
}
