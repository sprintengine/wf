import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: [
      "src/**/*.test.ts",
      "force5/src/**/*.test.ts",
      "tests/**/*.test.ts",
      "market/**/*.test.ts",
      "site/**/*.test.ts",
      "shared/**/*.test.ts",
      "community/**/*.test.ts",
      "mcp/**/*.test.ts",
      "ai/**/*.test.ts",
      "info/**/*.test.ts",
      "landing/**/*.test.ts",
      "companion/**/*.test.ts",
      "spot/**/*.test.ts",
      "alerts/**/*.test.ts",
      "comments/**/*.test.ts",
      "lostfound/**/*.test.ts",
      "videos/**/*.test.ts",
      "points/**/*.test.ts",
      "events/**/*.test.ts",
      "sessions/**/*.test.ts",
      "share/**/*.test.ts",
      "ui/**/*.test.{ts,tsx}",
    ],
  },
});
