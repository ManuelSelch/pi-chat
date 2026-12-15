import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("leaves Swift SDK testing and artifacts outside Chat", () => {
  for (const path of [
    "testing/swift-integration",
    "scripts/run-swift-integration.mjs",
    "scripts/sdk-artifacts.mjs",
    "vendor/pi-sdk-swift.bundle",
    "vendor/sdk-artifacts.json",
  ]) expect(existsSync(path), path).toBe(false);
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  expect(Object.keys(manifest.scripts).filter(name => /swift/i.test(name))).toEqual([]);
  const workflow = readFileSync(new URL("../../../../.github/workflows/tests.yml", import.meta.url), "utf8");
  expect(workflow).not.toContain("swift-integration");
  expect(workflow).not.toContain("macos-");
});

it("keeps Server and SDK sources outside the Chat package", () => {
  for (const path of ["src/server", "tsconfig.server.json"]) expect(existsSync(path), path).toBe(false);
  for (const path of ["../pi-server/src", "../pi-sdk-typescript/src"]) expect(existsSync(path), path).toBe(true);
});
