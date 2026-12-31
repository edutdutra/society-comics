import { expect, type Page, test } from "@playwright/test";
import { signIn, startSignedIn } from "../support/catalog";

test.beforeEach(startSignedIn);

/** O botão do menu do User no cabeçalho, pelo nome da conta. */
function menuButton(page: Page) {
  return page
    .getByRole("banner")
    .getByRole("button", { name: "Pessoa de Teste" });
}

test("o User vê o nome no cabeçalho e, sem foto, a inicial", async ({
  page,
}) => {
  await page.goto("/");

  await expect(menuButton(page)).toBeVisible();
  await expect(
    menuButton(page).locator('[data-slot="avatar-fallback"]'),
  ).toHaveText("P");
  await expect(page.locator('[data-slot="avatar-image"]')).toHaveCount(0);
});

test("com foto, o cabeçalho mostra a foto da conta", async ({
  page,
  context,
}) => {
  await signIn(context, "member", { withPhoto: true });
  await page.goto("/");

  await expect(
    menuButton(page).locator('[data-slot="avatar-image"]'),
  ).toHaveAttribute("src", /\/capas\/foto\.svg$/);
});

test('"Sair" encerra a sessão e leva a "Publicações" como Visitor', async ({
  page,
}) => {
  await page.goto("/minha-colecao");

  await menuButton(page).click();
  await page.getByRole("menuitem", { name: "Sair" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("Você saiu da sua conta.")).toBeVisible();
  await expect(menuButton(page)).toHaveCount(0);
  await page.goto("/minha-colecao");
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Fminha-colecao$/);
});

test("uma falha ao sair mostra o erro e mantém o User", async ({ page }) => {
  await page.route("**/api/auth/sair", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "internal_error", message: "boom" },
      }),
    }),
  );
  await page.goto("/");

  await menuButton(page).click();
  await page.getByRole("menuitem", { name: "Sair" }).click();

  await expect(page.getByText("Algo deu errado do nosso lado.")).toBeVisible();
  await expect(menuButton(page)).toBeVisible();
});
