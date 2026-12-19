import { expect, test } from "@playwright/test";
import { useDefaultCatalog, useEmptyCatalog } from "./support/catalog";

test.beforeAll(useEmptyCatalog);
test.afterAll(useDefaultCatalog);

test("o Catalog vazio avisa que não há publicações", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "O catálogo está vazio" }),
  ).toBeVisible();
  await expect(
    page.getByText("Ainda não há nenhuma publicação cadastrada."),
  ).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Páginas" })).toHaveCount(
    0,
  );
});
