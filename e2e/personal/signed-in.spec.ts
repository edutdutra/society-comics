import { expect, test } from "@playwright/test";
import { startSignedIn } from "../support/catalog";

test.beforeEach(startSignedIn);

test("quem já entrou e abre /entrar vai direto ao destino", async ({
  page,
}) => {
  await page.goto("/entrar?voltar=%2Flista-de-desejos");

  await expect(page).toHaveURL("/lista-de-desejos");
  await expect(
    page.getByRole("heading", { level: 1, name: "Lista de desejos" }),
  ).toBeVisible();
});

test("uma ação depois de a sessão terminar avisa e mostra a tela de Visitor", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await context.clearCookies();

  await page
    .getByRole("list", { name: "Publicações encontradas" })
    .getByRole("listitem")
    .first()
    .getByRole("button", { name: "Tenho" })
    .click();

  await expect(
    page.getByText("Sua sessão terminou. Entre de novo."),
  ).toBeVisible();
});
