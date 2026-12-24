import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { join } from "node:path";

// Reloaded plugins must use the shell's React and Mantine contexts, not a second copy.
const shared = {
  react: "react", "react/jsx-runtime": "jsx", "react/jsx-dev-runtime": "jsxDev",
  "react-dom": "reactDOM", "@mantine/core": "mantine", "@mantine/hooks": "mantineHooks",
};

export function createPluginWebBuilds() {
  const builds = new Map<string, Map<string, { body: string | Uint8Array; type: string }>>();
  return {
    async build(directory: string, entry: string): Promise<string> {
      const [{ build }, { default: tailwindcss }] = await Promise.all([import("vite"), import("@tailwindcss/vite")]);
      const token = randomBytes(16).toString("hex");
      const main = join(directory, "pi-chat-reload-web.mjs");
      await writeFile(main, `import './pi-chat-reload.css';\nexport { plugin } from ${JSON.stringify(entry)};\n`);
      await writeFile(join(directory, "pi-chat-reload.css"), [
        '@import "tailwindcss/theme.css" layer(theme);',
        '@import "tailwindcss/utilities.css" layer(utilities) source(none);',
        '@source "./dist";',
      ].join("\n"));
      const output = await build({
        root: directory, configFile: false, publicDir: false, logLevel: "silent", plugins: [tailwindcss()],
        base: `/api/pi-chat/plugin-builds/${token}/`,
        build: {
          write: false, minify: true,
          lib: { entry: main, formats: ["iife"], name: "piChatPluginBuild", fileName: () => "index.js", cssFileName: "plugin" },
          rolldownOptions: {
            external: Object.keys(shared),
            output: { globals: Object.fromEntries(Object.entries(shared).map(([id, name]) => [id, `__piChatPluginShared.${name}`])) },
          },
        },
      });
      const bundle = Array.isArray(output) && output.length === 1 ? output[0] : output;
      if (!bundle || !("output" in bundle)) throw new Error("Expected a single plugin web bundle.");
      const assets = new Map<string, { body: string | Uint8Array; type: string }>();
      const css = bundle.output.find(file => file.fileName === "plugin.css" && file.type === "asset");
      for (const file of bundle.output) {
        if (file.type === "chunk" && file.fileName === "index.js") {
          assets.set(file.fileName, { body: `${file.code}\nexport const plugin = piChatPluginBuild.plugin;\nexport const css = ${JSON.stringify(css?.type === "asset" ? String(css.source) : "")};`, type: "text/javascript" });
        } else if (file.type === "asset" && /\.m?js$/.test(file.fileName)) {
          assets.set(file.fileName, { body: file.source, type: "text/javascript" });
        } else if (file !== css) throw new Error(`Unsupported plugin web asset: ${file.fileName}`);
      }
      if (!assets.has("index.js")) throw new Error("Missing plugin web bundle.");
      builds.set(token, assets);
      return token;
    },
    install(server: Server) {
      const handlers = server.listeners("request");
      server.removeAllListeners("request");
      server.on("request", (request, response) => {
        const path = request.url?.split("?", 1)[0];
        if (request.method === "GET" && path?.startsWith("/api/pi-chat/plugin-builds/")) {
          const [, , , , token, ...file] = path.split("/");
          const asset = builds.get(token!)?.get(file.join("/"));
          if (!asset) { response.writeHead(404).end(); return; }
          response.writeHead(200, { "Content-Type": asset.type, "Cache-Control": "private, max-age=31536000, immutable", "Cross-Origin-Resource-Policy": "same-origin", "X-Content-Type-Options": "nosniff" });
          response.end(asset.body);
          return;
        }
        for (const handler of handlers) handler.call(server, request, response);
      });
    },
  };
}
