import { expect, type Locator, type Page, test } from "@playwright/test";
import { clearPersonalData } from "../support/catalog";

test.beforeEach(clearPersonalData);

const WISHLIST = "Itens da sua lista de desejos";

/**
 * Toca no botão e espera a resposta da API: o botão muda na hora (otimista),
 * e navegar antes da resposta perderia a escrita.
 */
async function clickAndWait(page: Page, button: Locator) {
  await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes("/api/wishlist"),
    ),
    button.click(),
  ]);
}

/** O cartão da Publication na lista com esse nome. */
function card(page: Page, list: string, title: string) {
  return page
    .getByRole("list", { name: list })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: title, exact: true }) });
}

/** Os títulos dos cartões da lista, na ordem da página. */
function titles(page: Page, list: string) {
  return page
    .getByRole("list", { name: list })
    .getByRole("listitem")
    .getByRole("link");
}

/** Toca em "Quero" no cartão da Publication em "Publicações". */
async function want(page: Page, title: string) {
  await clickAndWait(
    page,
    card(page, "Publicações encontradas", title).getByRole("button", {
      name: "Quero",
    }),
  );
}

test('"Quero" em Publicações põe a Publication na Lista de desejos, e tirar lá a faz sumir', async ({
  page,
}) => {
  await page.goto("/");
  await want(page, "Liga Estelar 01");

  const nav = page.getByRole("navigation", { name: "Principal" });
  await nav.getByRole("link", { name: "Lista de desejos" }).click();

  await expect(page).toHaveURL("/lista-de-desejos");
  await expect(
    page.getByRole("heading", { level: 1, name: "Lista de desejos" }),
  ).toBeVisible();
  await expect(
    nav.getByRole("link", { name: "Lista de desejos" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("1 item", { exact: true })).toBeVisible();
  const wanted = card(page, WISHLIST, "Liga Estelar 01");
  const wantButton = wanted.getByRole("button", { name: "Quero" });
  await expect(wantButton).toHaveAttribute("aria-pressed", "true");

  await clickAndWait(page, wantButton);

  await expect(page.getByText("Sua lista de desejos está vazia")).toBeVisible();
  await expect(wanted).toHaveCount(0);
});

test("a Lista de desejos começa pelos lançamentos recentes e também ordena pelas adicionadas por último", async ({
  page,
}) => {
  await page.goto("/");
  await want(page, "Liga Estelar 01");
  await want(page, "Guardiões da Aurora 12");

  await page.goto("/lista-de-desejos");
  await expect(titles(page, WISHLIST)).toHaveText([
    "Liga Estelar 01",
    "Guardiões da Aurora 12",
  ]);

  await page.goto("/lista-de-desejos?ordem=adicionadas");
  await expect(titles(page, WISHLIST)).toHaveText([
    "Guardiões da Aurora 12",
    "Liga Estelar 01",
  ]);
});

test('a Lista de desejos vazia mostra o aviso, com o link para "Publicações"', async ({
  page,
}) => {
  await page.goto("/lista-de-desejos");

  await expect(page.getByText("Sua lista de desejos está vazia")).toBeVisible();
  await page.getByRole("link", { name: "Ver publicações" }).click();

  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Publicações" }),
  ).toBeVisible();
});

/** Toca em "Desfazer" no toast e espera a resposta da API. */
async function undo(page: Page) {
  await expect(page.getByText("Removida da lista de desejos")).toBeVisible();
  await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes("/api/wishlist/undo"),
    ),
    page.getByRole("button", { name: "Desfazer" }).click(),
  ]);
}

test('tirar em Publicações mostra o toast, e "Desfazer" devolve o desejo e preenche o botão', async ({
  page,
}) => {
  await page.goto("/");
  const wantButton = () =>
    card(page, "Publicações encontradas", "Liga Estelar 01").getByRole(
      "button",
      { name: "Quero" },
    );
  await clickAndWait(page, wantButton());
  await clickAndWait(page, wantButton());
  await expect(wantButton()).toHaveAttribute("aria-pressed", "false");

  await undo(page);

  await expect(wantButton()).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(wantButton()).toHaveAttribute("aria-pressed", "true");
});

test("tirar o último desejo da Lista de desejos e desfazer o traz de volta", async ({
  page,
}) => {
  await page.goto("/");
  await want(page, "Liga Estelar 01");
  await page.goto("/lista-de-desejos");
  const wanted = card(page, WISHLIST, "Liga Estelar 01");
  await clickAndWait(page, wanted.getByRole("button", { name: "Quero" }));
  await expect(page.getByText("Sua lista de desejos está vazia")).toBeVisible();

  await undo(page);

  await expect(wanted.getByRole("button", { name: "Quero" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

/** Toca em "Tenho" no cartão da Lista de desejos e espera a resposta da API. */
async function buy(page: Page, title: string) {
  await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes("/api/collection"),
    ),
    card(page, WISHLIST, title).getByRole("button", { name: "Tenho" }).click(),
  ]);
}

test('"Tenho" no cartão da Lista de desejos move a Publication para "Minha coleção"', async ({
  page,
}) => {
  await page.goto("/");
  await want(page, "Liga Estelar 01");
  await page.goto("/lista-de-desejos");

  await buy(page, "Liga Estelar 01");

  await expect(page.getByText("Movida para sua coleção")).toBeVisible();
  await expect(page.getByText("Sua lista de desejos está vazia")).toBeVisible();
  await page.goto("/minha-colecao");
  await expect(
    card(page, "Itens da sua coleção", "Liga Estelar 01").getByRole("button", {
      name: "Tenho",
    }),
  ).toHaveAttribute("aria-pressed", "true");
});

test('"Desfazer" do "Tenho" na Lista de desejos devolve o desejo e tira da coleção', async ({
  page,
}) => {
  await page.goto("/");
  await want(page, "Liga Estelar 01");
  await page.goto("/lista-de-desejos");
  await buy(page, "Liga Estelar 01");
  await expect(page.getByText("Sua lista de desejos está vazia")).toBeVisible();

  await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes("/api/collection/undo"),
    ),
    page.getByRole("button", { name: "Desfazer" }).click(),
  ]);

  await expect(
    card(page, WISHLIST, "Liga Estelar 01").getByRole("button", {
      name: "Quero",
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto("/minha-colecao");
  await expect(page.getByText("Sua coleção está vazia")).toBeVisible();
});
