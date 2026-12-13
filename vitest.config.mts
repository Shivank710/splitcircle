import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Vite 8 reads the "@/*" alias from tsconfig.json natively; no plugin needed.
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
