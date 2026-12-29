import { expect, type Locator, type Page, test } from "@playwright/test";
import { clearPersonalData } from "../support/catalog";

test.beforeEach(clearPersonalData);

/**
 * Toca no botão e espera a resposta da API: o botão muda na hora (otimista),
 * e recarregar antes da resposta perderia a escrita.
 */
async function clickAndWait(page: Page, button: Locator) {
  await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes("/api/collection"),
    ),
    button.click(),
  ]);
}

/** O cartão da Publication na lista de "Publicações". */
function card(page: Page, title: string) {
  return page
    .getByRole("list", { name: "Publicações encontradas" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: title, exact: true }) });
}

test('"Tenho" no cartão marca a Publication, e o estado continua depois de recarregar', async ({
  page,
}) => {
  await page.goto("/");
  const own = card(page, "Liga Estelar 01").getByRole("button", {
    name: "Tenho",
  });
  await expect(own).toHaveAttribute("aria-pressed", "false");

  await clickAndWait(page, own);

  await expect(own).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(
    card(page, "Liga Estelar 01").getByRole("button", { name: "Tenho" }),
  ).toHaveAttribute("aria-pressed", "true");

  // tocar de novo tira da Collection
  await clickAndWait(
    page,
    card(page, "Liga Estelar 01").getByRole("button", { name: "Tenho" }),
  );
  await page.reload();
  await expect(
    card(page, "Liga Estelar 01").getByRole("button", { name: "Tenho" }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("com a API falhando, o botão volta ao estado anterior e aparece o toast de erro", async ({
  page,
}) => {
  await page.route("**/api/collection", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "internal_error", message: "falha de teste" },
      }),
    }),
  );
  await page.goto("/");
  const own = card(page, "Liga Estelar 01").getByRole("button", {
    name: "Tenho",
  });

  await own.click();

  await expect(
    page.getByRole("region", { name: /Notificações/ }),
  ).toContainText("Algo deu errado do nosso lado.");
  await expect(own).toHaveAttribute("aria-pressed", "false");
});

test.describe("no celular", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("o botão fica visível sem passar o mouse e funciona com toque", async ({
    page,
  }) => {
    await page.goto("/");
    const own = card(page, "Liga Estelar 01").getByRole("button", {
      name: "Tenho",
    });
    await expect(own).toBeVisible();

    await own.tap();

    await expect(own).toHaveAttribute("aria-pressed", "true");
  });
});

test('o cartão de "Mais da coleção" mostra o mesmo estado', async ({
  page,
}) => {
  await page.goto("/");
  await clickAndWait(
    page,
    card(page, "Crônicas de Vidro 01").getByRole("button", { name: "Tenho" }),
  );
  await expect(
    card(page, "Crônicas de Vidro 01").getByRole("button", { name: "Tenho" }),
  ).toHaveAttribute("aria-pressed", "true");

  await card(page, "Crônicas de Vidro 02").getByRole("link").click();

  const neighbors = page.getByRole("list", { name: /Outras publicações/ });
  await expect(
    neighbors
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: "Crônicas de Vidro 01" }) })
      .getByRole("button", { name: "Tenho" }),
  ).toHaveAttribute("aria-pressed", "true");
});
