import { defineConfig } from "vitest/config";
export default defineConfig({ test: { setupFiles: ["test/setup.ts"], include: ["test/**/*.test.ts", "test/infra-tests/*.test.js"], maxWorkers: 2 } });
