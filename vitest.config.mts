import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    exclude: ["e2e/**", "node_modules/**"],
    // só regras de negócio têm teste; até a primeira existir, não há arquivos
    passWithNoTests: true,
    // subir o Mongo em memória pode levar alguns segundos na primeira vez
    hookTimeout: 60_000,
  },
});
