import { defineConfig } from "vite-plus";

const laws = "tests/laws.test.ts";
const needing_linux = ["bind", "exports/build", "host", "wayland"].map((name) => `tests/native/${name}.test.ts`);
const elsewhere = process.platform === "linux" ? [] : needing_linux;
const shared = {
  environment: "node",
  env: { HERON_CACHE: "" },
  testTimeout: 90_000,
  hookTimeout: 120_000,
  globalSetup: "tests/compiler.ts",
} as const;

export default defineConfig({
  test: {
    projects: [
      { test: { ...shared, name: "tests", include: ["tests/**/*.test.ts"], exclude: [laws, ...elsewhere], sequence: { groupOrder: 0 } } },
      { test: { ...shared, name: "laws", include: [laws], sequence: { groupOrder: 1 } } },
    ],
  },
});
