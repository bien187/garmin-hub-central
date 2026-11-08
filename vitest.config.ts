import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // Komponenten-Tests (z. B. Easter Egg) rendern TSX mit dem automatischen JSX-Runtime
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node",
  },
});
