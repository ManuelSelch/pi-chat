import { dirname, delimiter } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { localBridge } from "../bridge.js";

const execFile = vi.hoisted(() => vi.fn((_file, _args, _options, callback) => {
  callback(null, JSON.stringify({ version: 1, worktree: "/sample", model: "example/model", provider: "openrouter", eligible: 0, cases: [] }));
  return {};
}));
vi.mock("node:child_process", () => ({ execFile }));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

test.each([[undefined, "/usr/bin/python3"], ["/trusted/bin/python3", "/trusted/bin/python3"]])(
  "launches the bridge with a trusted Python path when configured as %s", async (configured, executable) => {
    vi.stubEnv("PI_FOLLOW_UP_REVIEW_PYTHON", configured);
    vi.stubEnv("PI_FOLLOW_UP_REVIEW_BRIDGE", "/agent/plugin_review.py");
    vi.stubEnv("PATH", "/untrusted/bin");
    const signal = new AbortController().signal;

    await expect(localBridge.prepare("/sample", signal)).resolves.toMatchObject({ worktree: "/sample" });

    expect(execFile).toHaveBeenCalledExactlyOnceWith(executable, ["/agent/plugin_review.py", "prepare", "--", "/sample"],
      expect.objectContaining({ signal, env: expect.objectContaining({ PATH: [dirname(process.execPath), "/usr/bin", "/bin"].join(delimiter) }) }), expect.any(Function));
  },
);

test("refuses a relative Python executable without spawning", async () => {
  vi.stubEnv("PI_FOLLOW_UP_REVIEW_PYTHON", "bin/python3");
  vi.stubEnv("PI_FOLLOW_UP_REVIEW_BRIDGE", "/agent/plugin_review.py");

  await expect(localBridge.prepare("/sample", new AbortController().signal)).rejects.toThrow("Expected an absolute Python path.");
  expect(execFile).not.toHaveBeenCalled();
});
