import { expect, type Page, test } from "@playwright/test";
import { clearPersonalData, signIn } from "../support/catalog";

test.beforeEach(async ({ context }) => {
  await clearPersonalData();
  await signIn(context, "admin");
});

/** A lista de quem tem acesso. */
const peopleList = (page: Page) =>
  page.getByRole("list", { name: "Quem tem acesso" });

/** A linha da pessoa, pelo nome ou pelo e-mail. */
const row = (page: Page, text: string) =>
  peopleList(page).getByRole("listitem").filter({ hasText: text });

async function invite(page: Page, email: string) {
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByRole("button", { name: "Convidar" }).click();
  await expect(
    page.getByText(
      `Convite feito: ${email} já pode entrar com a conta Google.`,
    ),
  ).toBeVisible();
}

test("o Admin abre Pessoas pelo menu e não vê ações na própria linha", async ({
  page,
}) => {
  await page.goto("/");

  await page
    .getByRole("banner")
    .getByRole("button", { name: "Pessoa de Teste" })
    .click();
  await page.getByRole("menuitem", { name: "Pessoas" }).click();

  await expect(page).toHaveURL("/pessoas");
  await expect(
    page.getByRole("heading", { level: 1, name: "Pessoas" }),
  ).toBeVisible();
  const self = row(page, "Pessoa de Teste");
  await expect(self).toContainText("(você)");
  await expect(self).toContainText("Administrador");
  await expect(self.getByRole("button")).toHaveCount(0);
});

test("convidar faz o e-mail aparecer como Convidado", async ({ page }) => {
  await page.goto("/pessoas");

  await invite(page, "bia@example.com");

  await expect(row(page, "bia@example.com")).toContainText("Convidado");
  await expect(page.getByRole("textbox", { name: "E-mail" })).toHaveValue("");
});

test("remover o acesso tira a pessoa da lista", async ({ page }) => {
  await page.goto("/pessoas");
  await invite(page, "caio@example.com");

  await page
    .getByRole("button", { name: "Remover o acesso de caio@example.com" })
    .click();

  await expect(
    page.getByText("caio@example.com não tem mais acesso ao app."),
  ).toBeVisible();
  await expect(row(page, "caio@example.com")).toHaveCount(0);
});

test("o User comum não vê Pessoas no menu, e a página é a de não encontrada", async ({
  page,
  context,
}) => {
  await context.clearCookies();
  await signIn(context, "member");
  await page.goto("/");

  await page
    .getByRole("banner")
    .getByRole("button", { name: "Pessoa de Teste" })
    .click();
  await expect(page.getByRole("menuitem", { name: "Sair" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Pessoas" })).toHaveCount(0);

  await page.goto("/pessoas");
  await expect(
    page.getByRole("heading", { name: "Página não encontrada" }),
  ).toBeVisible();
});
