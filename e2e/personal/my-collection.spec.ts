import { expect, type Locator, type Page, test } from "@playwright/test";
import { startSignedIn } from "../support/catalog";

test.beforeEach(startSignedIn);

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

/** O cartão da Publication na lista com esse nome. */
function card(page: Page, list: string, title: string) {
  return page
    .getByRole("list", { name: list })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: title, exact: true }) });
}

test('"Tenho" em Publicações põe a Publication em "Minha coleção", e tirar lá a faz sumir', async ({
  page,
}) => {
  await page.goto("/");
  await clickAndWait(
    page,
    card(page, "Publicações encontradas", "Liga Estelar 01").getByRole(
      "button",
      { name: "Tenho" },
    ),
  );

  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Minha coleção" })
    .click();

  await expect(page).toHaveURL("/minha-colecao");
  await expect(
    page.getByRole("heading", { level: 1, name: "Minha coleção" }),
  ).toBeVisible();
  await expect(page.getByText("1 item", { exact: true })).toBeVisible();
  const mine = card(page, "Itens da sua coleção", "Liga Estelar 01");
  const own = mine.getByRole("button", { name: "Tenho" });
  await expect(own).toHaveAttribute("aria-pressed", "true");

  await clickAndWait(page, own);

  await expect(page.getByText("Sua coleção está vazia")).toBeVisible();
  await expect(mine).toHaveCount(0);
});

test('"Tenho" numa pré-venda a põe a caminho: o cartão mostra o caminhão, e "Minha coleção", o selo', async ({
  page,
}) => {
  await page.goto("/");
  const own = card(
    page,
    "Publicações encontradas",
    "Liga Estelar 01",
  ).getByRole("button", { name: "Tenho" });
  await expect(own.locator("svg.lucide-truck")).toHaveCount(0);

  await clickAndWait(page, own);

  await expect(own).toHaveAttribute("aria-pressed", "true");
  await expect(own.locator("svg.lucide-truck")).toBeVisible();
  await page.reload();
  await expect(own.locator("svg.lucide-truck")).toBeVisible();

  await page.goto("/minha-colecao");
  const mine = card(page, "Itens da sua coleção", "Liga Estelar 01");
  await expect(mine.getByText("A caminho", { exact: true })).toBeVisible();
  await expect(
    mine.getByRole("button", { name: "Tenho" }).locator("svg.lucide-truck"),
  ).toBeVisible();
});

test('"Chegou" em "Minha coleção" tira o selo "A caminho", e "Desfazer" o devolve', async ({
  page,
}) => {
  await page.goto("/");
  await clickAndWait(
    page,
    card(page, "Publicações encontradas", "Liga Estelar 01").getByRole(
      "button",
      { name: "Tenho" },
    ),
  );
  await page.goto("/minha-colecao");
  const mine = card(page, "Itens da sua coleção", "Liga Estelar 01");
  const badge = mine.getByText("A caminho", { exact: true });
  await expect(badge).toBeVisible();

  await clickAndWait(page, mine.getByRole("button", { name: "Chegou" }));

  await expect(page.getByText("Marcada como chegou")).toBeVisible();
  await expect(badge).toHaveCount(0);
  await expect(
    mine.getByRole("button", { name: "Tenho" }).locator("svg.lucide-truck"),
  ).toHaveCount(0);
  // o item continua no mesmo lugar, agora como "Tenho"
  await expect(mine.getByRole("button", { name: "Tenho" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await clickAndWait(page, page.getByRole("button", { name: "Desfazer" }));

  await expect(badge).toBeVisible();
  await page.reload();
  await expect(badge).toBeVisible();
});

test('o filtro "A caminho" em "Minha coleção" mostra só o item a caminho e fica no endereço', async ({
  page,
}) => {
  await page.goto("/");
  // a pré-venda entra a caminho; a outra, como "Tenho"
  for (const title of ["Liga Estelar 01", "Capitã Nebulosa 03"]) {
    await clickAndWait(
      page,
      card(page, "Publicações encontradas", title).getByRole("button", {
        name: "Tenho",
      }),
    );
  }
  await page.goto("/minha-colecao");
  await expect(page.getByText("2 itens", { exact: true })).toBeVisible();
  const onOrder = page.getByRole("checkbox", { name: "A caminho" });

  // os filtros só navegam depois que a página hidrata
  await expect(async () => {
    await onOrder.check();
    await expect(page).toHaveURL("/minha-colecao?a-caminho=sim", {
      timeout: 1000,
    });
  }).toPass();

  await expect(page.getByText("1 item", { exact: true })).toBeVisible();
  const items = page
    .getByRole("list", { name: "Itens da sua coleção" })
    .getByRole("listitem");
  await expect(items).toHaveCount(1);
  await expect(items).toContainText("Liga Estelar 01");
  await page.reload();
  await expect(onOrder).toBeChecked();
  await expect(items).toHaveCount(1);
});

test('"Minha coleção" vazia mostra o aviso, com o link para "Publicações"', async ({
  page,
}) => {
  await page.goto("/minha-colecao");

  await expect(page.getByText("Sua coleção está vazia")).toBeVisible();
  await page.getByRole("link", { name: "Ver publicações" }).click();

  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Publicações" }),
  ).toBeVisible();
});

test("o cabeçalho marca a página atual", async ({ page }) => {
  const nav = page.getByRole("navigation", { name: "Principal" });

  await page.goto("/");
  await expect(nav.getByRole("link", { name: "Publicações" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    nav.getByRole("link", { name: "Minha coleção" }),
  ).not.toHaveAttribute("aria-current");

  await page.goto("/minha-colecao");
  await expect(
    nav.getByRole("link", { name: "Minha coleção" }),
  ).toHaveAttribute("aria-current", "page");
});

test('a busca em "Minha coleção" procura só na coleção', async ({ page }) => {
  await page.goto("/");
  await clickAndWait(
    page,
    card(page, "Publicações encontradas", "Liga Estelar 01").getByRole(
      "button",
      { name: "Tenho" },
    ),
  );

  await page.goto("/minha-colecao");
  const search = page.getByRole("searchbox", { name: "Buscar publicações" });
  await search.fill("liga");
  await search.press("Enter");

  await expect(page).toHaveURL("/minha-colecao?busca=liga");
  await expect(
    card(page, "Itens da sua coleção", "Liga Estelar 01"),
  ).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Itens da sua coleção" })
      .getByRole("listitem"),
  ).toHaveCount(1);
});

/** Toca em "Desfazer" no toast e espera a resposta da API. */
async function undo(page: Page) {
  await expect(page.getByText("Removida da sua coleção")).toBeVisible();
  await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes("/api/collection/undo"),
    ),
    page.getByRole("button", { name: "Desfazer" }).click(),
  ]);
}

test('tirar em Publicações mostra o toast, e "Desfazer" devolve o item e preenche o botão', async ({
  page,
}) => {
  await page.goto("/");
  const own = () =>
    card(page, "Publicações encontradas", "Liga Estelar 01").getByRole(
      "button",
      { name: "Tenho" },
    );
  await clickAndWait(page, own());
  await clickAndWait(page, own());
  await expect(own()).toHaveAttribute("aria-pressed", "false");

  await undo(page);

  await expect(own()).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(own()).toHaveAttribute("aria-pressed", "true");
});

test('tirar o último item de "Minha coleção" e desfazer o traz de volta', async ({
  page,
}) => {
  await page.goto("/");
  await clickAndWait(
    page,
    card(page, "Publicações encontradas", "Liga Estelar 01").getByRole(
      "button",
      { name: "Tenho" },
    ),
  );
  await page.goto("/minha-colecao");
  const mine = card(page, "Itens da sua coleção", "Liga Estelar 01");
  await clickAndWait(page, mine.getByRole("button", { name: "Tenho" }));
  await expect(page.getByText("Sua coleção está vazia")).toBeVisible();

  await undo(page);

  await expect(mine.getByRole("button", { name: "Tenho" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
