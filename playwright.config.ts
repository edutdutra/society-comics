import { defineConfig, devices } from "@playwright/test";
import { MONGO_DB, MONGO_PORT, SUPPORT_PORT } from "./e2e/support/fixtures";

const PORT = 3100;
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    // volta o Catalog às Publications de teste, caso o servidor de apoio
    // tenha sido reaproveitado de outra execução
    { name: "setup", testMatch: /catalog\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
      testIgnore: [
        /empty-catalog\.spec\.ts/,
        /personal\/.*\.spec\.ts/,
        /people\/.*\.spec\.ts/,
      ],
    },
    // Collection e Wishlist: mudam os dados pessoais, então rodam em série,
    // depois dos demais, e cada teste começa com as listas vazias
    {
      name: "pessoal",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["chromium"],
      testMatch: /personal\/.*\.spec\.ts/,
      fullyParallel: false,
      workers: 1,
    },
    // "Pessoas": convida e remove Users, então roda em série, depois das
    // listas pessoais, com um Admin
    {
      name: "pessoas",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["pessoal"],
      testMatch: /people\/.*\.spec\.ts/,
      fullyParallel: false,
      workers: 1,
    },
    // esvazia o Catalog: roda sozinho, depois dos demais
    {
      name: "catalogo vazio",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["pessoas"],
      testMatch: /empty-catalog\.spec\.ts/,
    },
  ],
  webServer: [
    {
      // Mongo em memória com as Publications de teste, e as capas
      command: "pnpm tsx e2e/support/server.ts",
      url: `http://localhost:${SUPPORT_PORT}`,
      reuseExistingServer: !isCI,
      timeout: 120_000,
    },
    {
      // No CI testa o build de produção; local usa o dev server (mais rápido).
      command: isCI ? `pnpm start --port ${PORT}` : `pnpm dev --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !isCI,
      timeout: 120_000,
      env: {
        MONGODB_URI: `mongodb://127.0.0.1:${MONGO_PORT}`,
        MONGODB_DB: MONGO_DB,
      },
    },
  ],
});
