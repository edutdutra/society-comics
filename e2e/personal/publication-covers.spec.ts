import { expect, type Locator, type Page, test } from "@playwright/test";
import { clearPersonalData } from "../support/catalog";
import { SUPPORT_PORT } from "../support/fixtures";

test.beforeEach(clearPersonalData);

const TITLE = "Capitã Nebulosa 03";

/** Abre a página da Publication a partir de "Publicações". */
async function openPublication(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: TITLE, exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: TITLE }),
  ).toBeVisible();
}

/**
 * Toca no botão e espera a resposta da API: o botão muda na hora (otimista),
 * e navegar antes da resposta perderia a escrita.
 */
async function clickAndWait(page: Page, button: Locator) {
  await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes("/api/collection"),
    ),
    button.click(),
  ]);
}

/** O cartão da Publication em "Minha coleção". */
function myCard(page: Page) {
  return page
    .getByRole("list", { name: "Itens da sua coleção" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: TITLE, exact: true }) });
}

test('"Tenho" numa capa variante faz o cartão de "Minha coleção" mostrar a capa variante', async ({
  page,
}) => {
  await openPublication(page);
  const variants = page.getByRole("region", { name: "Capas variantes" });
  const ownVariant = variants.getByRole("button", {
    name: "Tenho a capa variante 1",
  });
  const ownMain = page.getByRole("button", { name: "Tenho", exact: true });

  await clickAndWait(page, ownVariant);

  await expect(ownVariant).toHaveAttribute("aria-pressed", "true");
  await expect(ownMain).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(
    variants.getByRole("button", { name: "Tenho a capa variante 1" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.goto("/minha-colecao");
  await expect(myCard(page)).toHaveCount(1);
  await expect(myCard(page).locator("img")).toHaveAttribute(
    "src",
    `http://localhost:${SUPPORT_PORT}/capas/caneb003v.svg`,
  );
});

test('o "Tenho" ao lado do título marca a capa principal, e a variante vira outro cartão', async ({
  page,
}) => {
  await openPublication(page);
  const ownMain = page.getByRole("button", { name: "Tenho", exact: true });

  await clickAndWait(page, ownMain);
  await clickAndWait(
    page,
    page
      .getByRole("region", { name: "Capas variantes" })
      .getByRole("button", { name: "Tenho a capa variante 1" }),
  );

  await expect(ownMain).toHaveAttribute("aria-pressed", "true");
  await page.goto("/minha-colecao");
  await expect(page.getByText("2 itens", { exact: true })).toBeVisible();
  await expect(myCard(page)).toHaveCount(2);
});

/** O cartão da Publication na Lista de desejos. */
function wishCard(page: Page) {
  return page
    .getByRole("list", { name: "Itens da sua lista de desejos" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: TITLE, exact: true }) });
}

/** Toca no botão e espera a resposta da API da Wishlist. */
async function clickAndWaitWish(page: Page, button: Locator) {
  await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes("/api/wishlist"),
    ),
    button.click(),
  ]);
}

test('"Quero" numa capa variante faz o cartão da Lista de desejos mostrar a capa variante, e o "Quero" dele tira só aquele desejo', async ({
  page,
}) => {
  await openPublication(page);
  const variants = page.getByRole("region", { name: "Capas variantes" });
  const wantVariant = variants.getByRole("button", {
    name: "Quero a capa variante 1",
  });

  await clickAndWaitWish(page, wantVariant);

  await expect(wantVariant).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Quero", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");

  await page.goto("/lista-de-desejos");
  await expect(wishCard(page).locator("img")).toHaveAttribute(
    "src",
    `http://localhost:${SUPPORT_PORT}/capas/caneb003v.svg`,
  );

  await clickAndWaitWish(
    page,
    wishCard(page).getByRole("button", { name: "Quero" }),
  );
  await expect(page.getByText("Sua lista de desejos está vazia")).toBeVisible();
});

test('"Tenho" no cartão de uma capa variante desejada a põe em "Minha coleção"', async ({
  page,
}) => {
  await openPublication(page);
  await clickAndWaitWish(
    page,
    page
      .getByRole("region", { name: "Capas variantes" })
      .getByRole("button", { name: "Quero a capa variante 1" }),
  );
  await page.goto("/lista-de-desejos");

  await clickAndWait(
    page,
    wishCard(page).getByRole("button", { name: "Tenho" }),
  );

  await expect(page.getByText("Sua lista de desejos está vazia")).toBeVisible();
  await page.goto("/minha-colecao");
  await expect(myCard(page).locator("img")).toHaveAttribute(
    "src",
    `http://localhost:${SUPPORT_PORT}/capas/caneb003v.svg`,
  );
});
