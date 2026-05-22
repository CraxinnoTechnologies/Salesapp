import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globals: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      // server-only is a runtime guard that Next.js handles at build time; in
      // tests we just stub it to a no-op so importing services doesn't blow up.
      "server-only": path.resolve(__dirname, "tests/server-only-stub.ts"),
    },
  },
});
