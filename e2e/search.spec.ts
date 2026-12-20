import { expect, type Page, test } from "@playwright/test";

const grid = (page: Page) =>
  page.getByRole("list", { name: "Publicações encontradas" });

const searchbox = (page: Page) =>
  page.getByRole("searchbox", { name: "Buscar publicações" });

async function search(page: Page, text: string) {
  await searchbox(page).fill(text);
  await searchbox(page).press("Enter");
}

test("buscar atualiza o endereço e a lista, ignorando acentos", async ({
  page,
}) => {
  await page.goto("/");

  await search(page, "capita nebulosa");

  await expect(page).toHaveURL("/?busca=capita+nebulosa");
  // a Liga Estelar 01 entra porque reúne uma Issue da Series Capitã Nebulosa
  await expect(page.getByText("2 publicações", { exact: true })).toBeVisible();
  await expect(grid(page).getByRole("listitem")).toHaveText([
    /Capitã Nebulosa 03/,
    /Liga Estelar 01/,
  ]);
  await expect(searchbox(page)).toHaveValue("capita nebulosa");
});

test("buscar uma edição original mostra as Publications que a reúnem", async ({
  page,
}) => {
  await page.goto("/");

  await search(page, "Capitã Nebulosa (2024) 5");

  const items = grid(page).getByRole("listitem");
  await expect(items).toHaveText([/Liga Estelar 01/, /Capitã Nebulosa 03/]);
  for (const item of await items.all()) {
    await expect(item).toContainText("Contém Capitã Nebulosa (2024) #5");
  }
});

test("voltar no navegador restaura a busca anterior", async ({ page }) => {
  await page.goto("/");
  await search(page, "liga");
  await expect(grid(page).getByRole("listitem")).toHaveText([
    /Liga Estelar 01/,
  ]);
  await search(page, "cronicas");
  await expect(page.getByText("25 publicações")).toBeVisible();

  await page.goBack();

  await expect(page).toHaveURL("/?busca=liga");
  await expect(grid(page).getByRole("listitem")).toHaveText([
    /Liga Estelar 01/,
  ]);
  await expect(searchbox(page)).toHaveValue("liga");
});

test("a paginação mantém a busca", async ({ page }) => {
  await page.goto("/?busca=cronicas");

  await page
    .getByRole("navigation", { name: "Páginas" })
    .getByRole("link", { name: "Próxima página" })
    .click();

  await expect(page).toHaveURL("/?busca=cronicas&pagina=2");
  await expect(grid(page).getByRole("listitem")).toHaveText([
    /Crônicas de Vidro 25/,
  ]);
});

test("uma busca sem resultado avisa, e o link limpa a busca", async ({
  page,
}) => {
  await page.goto("/");
  await search(page, "inexistente");

  await expect(
    page.getByRole("heading", { name: "Nenhuma publicação encontrada" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Limpar busca e filtros" }).click();

  await expect(page).toHaveURL("/");
  await expect(grid(page).getByRole("listitem")).toHaveCount(24);
  await expect(searchbox(page)).toHaveValue("");
});

test("um texto de busca enorme no endereço não derruba a página", async ({
  page,
}) => {
  await page.goto(`/?busca=${"liga ".repeat(100)}`);

  await expect(grid(page).getByRole("listitem")).toHaveText([/Liga/]);
});
