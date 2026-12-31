import { expect, type Locator, type Page, test } from "@playwright/test";
import { startSignedIn } from "../support/catalog";
import { SUPPORT_PORT } from "../support/fixtures";

test.beforeEach(startSignedIn);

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

test("na página da Publication, cada capa que tenho troca entre Tenho e A caminho", async ({
  page,
}) => {
  await openPublication(page);
  const ownMain = page.getByRole("button", { name: "Tenho", exact: true });
  const variants = page.getByRole("region", { name: "Capas variantes" });
  await clickAndWait(page, ownMain);
  await clickAndWait(
    page,
    variants.getByRole("button", { name: "Tenho a capa variante 1" }),
  );

  // a capa principal chegou: a troca a põe a caminho, com o caminhão no "Tenho"
  await clickAndWait(
    page,
    page.getByRole("button", { name: "A caminho", exact: true }),
  );

  await expect(page.getByText("Marcada como a caminho")).toBeVisible();
  await expect(ownMain.locator("svg.lucide-truck")).toBeVisible();
  await page.reload();
  await expect(ownMain.locator("svg.lucide-truck")).toBeVisible();

  // "Chegou" a devolve a "Tenho", sem mexer na variante
  await clickAndWait(
    page,
    page.getByRole("button", { name: "Chegou", exact: true }),
  );

  await expect(ownMain.locator("svg.lucide-truck")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "A caminho", exact: true }),
  ).toBeVisible();
  await expect(
    variants.getByRole("button", { name: "Capa variante 1 a caminho" }),
  ).toBeVisible();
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
