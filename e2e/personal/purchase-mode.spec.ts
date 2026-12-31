import { expect, type Locator, type Page, test } from "@playwright/test";
import { startSignedIn } from "../support/catalog";

test.beforeEach(startSignedIn);

const BANNER_TEXT =
  "Modo compra ligado: o que você marcar entra como A caminho";

/** O cartão da Publication na lista com esse nome. */
function card(page: Page, list: string, title: string) {
  return page
    .getByRole("list", { name: list })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: title, exact: true }) });
}

/** A faixa do Modo compra, abaixo do cabeçalho. */
function banner(page: Page) {
  return page.getByRole("region", { name: "Modo compra" });
}

/** Toca no botão e espera a resposta da API da Collection. */
async function clickAndWait(page: Page, button: Locator) {
  await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes("/api/collection"),
    ),
    button.click(),
  ]);
}

test("no Modo compra, o que marco entra como A caminho, até desligar", async ({
  page,
}) => {
  await page.goto("/");
  const menu = page
    .getByRole("banner")
    .getByRole("button", { name: "Pessoa de Teste" });

  // o menu só responde depois que a página hidrata
  await expect(async () => {
    await menu.click();
    await page
      .getByRole("menuitemcheckbox", { name: "Modo compra" })
      .click({ timeout: 1000 });
    await expect(banner(page)).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(
    page.getByRole("menuitemcheckbox", { name: "Modo compra" }),
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(banner(page)).toContainText(BANNER_TEXT);

  const titles = ["Capitã Nebulosa 03", "Guardiões da Aurora 12"];
  for (const title of titles) {
    const own = card(page, "Publicações encontradas", title).getByRole(
      "button",
      { name: "Tenho" },
    );
    // desligado, o "Tenho" já mostra o caminhão
    await expect(own.locator("svg.lucide-truck")).toBeVisible();
    await clickAndWait(page, own);
    await expect(own).toHaveAttribute("aria-pressed", "true");
  }

  // o modo sobrevive a recarregar, e a faixa já vem do server, sem piscar
  await page.reload();
  await expect(banner(page)).toBeVisible();
  const html = await (await page.request.get("/")).text();
  expect(html).toContain(BANNER_TEXT);

  await page.goto("/minha-colecao");
  for (const title of titles) {
    await expect(
      card(page, "Itens da sua coleção", title).getByText("A caminho", {
        exact: true,
      }),
    ).toBeVisible();
  }

  await banner(page).getByRole("button", { name: "Desligar" }).click();

  await expect(banner(page)).toHaveCount(0);
  await page.goto("/");
  await expect(banner(page)).toHaveCount(0);
  await expect(
    card(page, "Publicações encontradas", "Liga Estelar 01")
      .getByRole("button", { name: "Tenho" })
      .locator("svg.lucide-book-check"),
  ).toBeVisible();
});

test("sem a Cookie Store API (Safari antigo), o modo também fica gravado", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "cookieStore", { value: undefined });
  });
  await page.goto("/");
  const menu = page
    .getByRole("banner")
    .getByRole("button", { name: "Pessoa de Teste" });

  await expect(async () => {
    await menu.click();
    await page
      .getByRole("menuitemcheckbox", { name: "Modo compra" })
      .click({ timeout: 1000 });
    await expect(banner(page)).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.reload();
  await expect(banner(page)).toBeVisible();

  await banner(page).getByRole("button", { name: "Desligar" }).click();
  await expect(banner(page)).toHaveCount(0);
  await page.reload();
  await expect(banner(page)).toHaveCount(0);
});

test("o Visitor não vê o Modo compra, mesmo com o cookie", async ({
  page,
  context,
}) => {
  // sem a sessão, só o cookie do modo
  await context.clearCookies();
  const { baseURL } = test.info().project.use;
  await context.addCookies([
    { name: "sc_purchase_mode", value: "1", url: baseURL },
  ]);
  await page.goto("/");

  await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
});
