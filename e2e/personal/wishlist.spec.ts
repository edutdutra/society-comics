import { expect, type Locator, type Page, test } from "@playwright/test";
import { clearPersonalData } from "../support/catalog";

test.beforeEach(clearPersonalData);

/**
 * Toca no botão e espera a resposta da API: o botão muda na hora (otimista),
 * e recarregar antes da resposta perderia a escrita.
 */
async function clickAndWait(page: Page, button: Locator, path: string) {
  await Promise.all([
    page.waitForResponse((response) => response.url().includes(path)),
    button.click(),
  ]);
}

/** Um botão do cartão da Publication na lista de "Publicações". */
function cardButton(page: Page, title: string, name: "Quero" | "Tenho") {
  return page
    .getByRole("list", { name: "Publicações encontradas" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: title, exact: true }) })
    .getByRole("button", { name });
}

test('"Quero" no cartão preenche o botão, continua depois de recarregar e sai ao tocar de novo', async ({
  page,
}) => {
  await page.goto("/");
  const want = cardButton(page, "Liga Estelar 01", "Quero");
  await expect(want).toHaveAttribute("aria-pressed", "false");

  await clickAndWait(page, want, "/api/wishlist");

  await expect(want).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(cardButton(page, "Liga Estelar 01", "Quero")).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await clickAndWait(
    page,
    cardButton(page, "Liga Estelar 01", "Quero"),
    "/api/wishlist",
  );
  await page.reload();
  await expect(cardButton(page, "Liga Estelar 01", "Quero")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test('com a Publication na Collection, "Quero" mostra o toast do erro e o botão volta', async ({
  page,
}) => {
  await page.goto("/");
  await clickAndWait(
    page,
    cardButton(page, "Liga Estelar 01", "Tenho"),
    "/api/collection",
  );
  const want = cardButton(page, "Liga Estelar 01", "Quero");

  await clickAndWait(page, want, "/api/wishlist");

  await expect(page.getByText("Você já tem esta capa.")).toBeVisible();
  await expect(want).toHaveAttribute("aria-pressed", "false");
});

test('"Tenho" numa Publication que eu queria tira o desejo', async ({
  page,
}) => {
  await page.goto("/");
  await clickAndWait(
    page,
    cardButton(page, "Liga Estelar 01", "Quero"),
    "/api/wishlist",
  );

  await clickAndWait(
    page,
    cardButton(page, "Liga Estelar 01", "Tenho"),
    "/api/collection",
  );

  await page.reload();
  await expect(cardButton(page, "Liga Estelar 01", "Tenho")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(cardButton(page, "Liga Estelar 01", "Quero")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});
