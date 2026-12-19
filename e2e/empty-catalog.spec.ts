import { expect, test } from "@playwright/test";
import { useDefaultCatalog, useEmptyCatalog } from "./support/catalog";

test.beforeAll(useEmptyCatalog);
test.afterAll(useDefaultCatalog);

test("o Catalog vazio explica como importar pelo terminal", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "O catálogo está vazio" }),
  ).toBeVisible();
  await expect(page.getByText("pnpm catalog:import <url>")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Páginas" })).toHaveCount(
    0,
  );
});
