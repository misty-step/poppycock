import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "convex-test": fileURLToPath(
        new URL("../.parlor/integrations/cloudflare/dist/src/testing.js", import.meta.url),
      ),
    },
  },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
