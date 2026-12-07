import { copyFile } from "node:fs/promises";
await copyFile(new URL("../src/markdown/styles.css", import.meta.url), new URL("../dist/markdown/styles.css", import.meta.url));
