import { defineConfig } from "vitest/config";

// Desktop-launched pipelines can inherit NODE_ENV=production. Set it before Vite resolves browser dependencies.
process.env.NODE_ENV = "test";

export default defineConfig({
  test: {
    maxWorkers: 2,
  },
});
