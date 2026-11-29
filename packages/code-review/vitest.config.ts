import { defineConfig, mergeConfig } from "vitest/config";
import defaults from "../../config/plugins/vitest.js";
export default mergeConfig(defaults, defineConfig({ test: { setupFiles: ["src/comments/__tests__/setup.ts"] } }));
