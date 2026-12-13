import { expect, test } from "@playwright/test";

test("a página inicial mostra o nome do app em pt-BR", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Society Comics");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Society Comics",
  );
  await expect(page.getByText("Seus quadrinhos, organizados.")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
});
