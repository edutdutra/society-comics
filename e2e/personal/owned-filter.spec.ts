import { expect, type Locator, type Page, test } from "@playwright/test";
import { clearPersonalData } from "../support/catalog";

test.beforeEach(clearPersonalData);

const items = (page: Page) =>
  page
    .getByRole("list", { name: "Publicações encontradas" })
    .getByRole("listitem");

/** O cartão da Publication na lista de "Publicações". */
function card(page: Page, title: string) {
  return items(page).filter({
    has: page.getByRole("link", { name: title, exact: true }),
  });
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

/**
 * Faz a mudança até o endereço ser `url`: os filtros só navegam depois que
 * a página hidrata.
 */
async function changeUntil(
  page: Page,
  change: () => Promise<void>,
  url: string,
) {
  await expect(async () => {
    await change();
    await expect(page).toHaveURL(url, { timeout: 1000 });
  }).toPass();
}

test('o filtro "Não tenho" esconde o que está na Collection e fica no endereço; "Tenho" mostra só isso', async ({
  page,
}) => {
  await page.goto("/");
  await clickAndWait(
    page,
    card(page, "Liga Estelar 01").getByRole("button", { name: "Tenho" }),
  );
  const owned = page.getByRole("combobox", { name: "Minha coleção" });

  await changeUntil(
    page,
    () => owned.selectOption("Não tenho").then(),
    "/?tenho=nao",
  );
  await expect(page.getByText("29 publicações", { exact: true })).toBeVisible();
  await expect(card(page, "Liga Estelar 01")).toHaveCount(0);
  await expect(page.getByText("Minha coleção: Não tenho")).toBeVisible();

  await changeUntil(
    page,
    () => owned.selectOption("Tenho").then(),
    "/?tenho=sim",
  );
  await expect(items(page)).toHaveText([/Liga Estelar 01/]);

  await page.goto("/minha-colecao");
  await expect(
    page.getByRole("combobox", { name: "Minha coleção" }),
  ).toHaveCount(0);
});
