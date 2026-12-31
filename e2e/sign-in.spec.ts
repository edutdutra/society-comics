import { expect, test } from "@playwright/test";

test("o Visitor que abre Minha coleção vai a /entrar, com o voltar levado ao Google", async ({
  page,
}) => {
  await page.goto("/minha-colecao?busca=liga");

  await expect(page).toHaveURL(
    "/entrar?voltar=%2Fminha-colecao%3Fbusca%3Dliga",
  );
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Entrar com Google" }),
  ).toHaveAttribute(
    "href",
    "/api/auth/google?voltar=%2Fminha-colecao%3Fbusca%3Dliga",
  );
});

test("o Visitor que abre a Lista de desejos também vai a /entrar", async ({
  page,
}) => {
  await page.goto("/lista-de-desejos");

  await expect(page).toHaveURL("/entrar?voltar=%2Flista-de-desejos");
});

test("o Visitor navega em Publicações e abre uma Publication", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("link", { name: "Capitã Nebulosa 03", exact: true })
    .click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Capitã Nebulosa 03" }),
  ).toBeVisible();
});

test("/entrar com acesso pendente mostra o aviso com o e-mail", async ({
  page,
}) => {
  await page.goto("/entrar?acesso=pendente&email=ana%40example.com");

  const notice = page.getByRole("status");
  await expect(notice).toContainText("Seu acesso ainda não foi liberado.");
  await expect(notice).toContainText(
    "Quem administra o app já pode ver seu pedido.",
  );
  await expect(notice).toContainText("ana@example.com");
});

test("/entrar com falha avisa e oferece tentar de novo", async ({ page }) => {
  await page.goto("/entrar?erro=falhou");

  // o Next tem o próprio `alert` (o anunciador de rotas)
  await expect(
    page.getByRole("alert").filter({ hasText: "Não deu para entrar." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Tentar de novo" }),
  ).toBeVisible();
});

test("um voltar de fora do app vira a página inicial", async ({ page }) => {
  await page.goto("/entrar?voltar=%2F%2Foutro-site.test");

  await expect(
    page.getByRole("link", { name: "Entrar com Google" }),
  ).toHaveAttribute("href", "/api/auth/google?voltar=%2F");
});

test('o filtro "Tenho" no endereço é ignorado para o Visitor', async ({
  page,
}) => {
  await page.goto("/?tenho=sim");

  await expect(page.getByText("30 publicações", { exact: true })).toBeVisible();
});

test("o Visitor não vê o menu do User no cabeçalho", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: "Publicações" }),
  ).toBeVisible();
  await expect(
    page.getByRole("banner").getByRole("button", { name: "Pessoa de Teste" }),
  ).toHaveCount(0);
});

test("o Visitor vê os cartões sem as ações e sem o filtro da Collection", async ({
  page,
}) => {
  await page.goto("/");

  const cards = page.getByRole("list", { name: "Publicações encontradas" });
  await expect(cards.getByRole("listitem").first()).toBeVisible();
  await expect(cards.getByRole("button")).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Minha coleção" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Coleção da editora" }),
  ).toBeVisible();
});

test("o cabeçalho do Visitor tem Entrar, com a página atual em voltar, e só Publicações", async ({
  page,
}) => {
  await page.goto("/?busca=liga");

  const header = page.getByRole("banner");
  await expect(
    header.getByRole("link", { name: "Entrar", exact: true }),
  ).toHaveAttribute("href", "/entrar?voltar=%2F%3Fbusca%3Dliga");
  const nav = header.getByRole("navigation", { name: "Principal" });
  await expect(nav.getByRole("link")).toHaveText(["Publicações"]);

  await header.getByRole("link", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/entrar?voltar=%2F%3Fbusca%3Dliga");
  await expect(
    page.getByRole("link", { name: "Entrar com Google" }),
  ).toHaveAttribute("href", "/api/auth/google?voltar=%2F%3Fbusca%3Dliga");
});

test("o Visitor que abre Pessoas vai a /entrar", async ({ page }) => {
  await page.goto("/pessoas");

  await expect(page).toHaveURL("/entrar?voltar=%2Fpessoas");
});
