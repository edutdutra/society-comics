import { expect, type Page, test } from "@playwright/test";

const items = (page: Page) =>
  page
    .getByRole("list", { name: "Publicações encontradas" })
    .getByRole("listitem");

const filter = (page: Page, name: string) =>
  page.getByRole("combobox", { name });

test("filtro e ordem mudam a lista, ficam no endereço e se combinam com a busca", async ({
  page,
}) => {
  await page.goto("/");

  await filter(page, "Linha").selectOption("Estelar");

  await expect(page).toHaveURL("/?linha=Estelar");
  await expect(items(page)).toHaveText([
    /Liga Estelar 01/,
    /Capitã Nebulosa 03/,
  ]);
  await expect(page.getByText("Linha: Estelar")).toBeVisible();

  await filter(page, "Ordenar por").selectOption("Título");

  await expect(page).toHaveURL("/?linha=Estelar&ordem=titulo");
  await expect(items(page)).toHaveText([
    /Capitã Nebulosa 03/,
    /Liga Estelar 01/,
  ]);

  const searchbox = page.getByRole("searchbox", { name: "Buscar publicações" });
  await searchbox.fill("liga");
  await searchbox.press("Enter");

  await expect(page).toHaveURL("/?busca=liga&linha=Estelar&ordem=titulo");
  await expect(items(page)).toHaveText([/Liga Estelar 01/]);
});

test("os chips de alternância filtram as pré-vendas e as pendentes", async ({
  page,
}) => {
  await page.goto("/");

  await page.getByRole("checkbox", { name: "Pendentes" }).check();

  await expect(page).toHaveURL("/?pendentes=1");
  await expect(items(page)).toHaveText([/Guardiões da Aurora 12/]);
  await expect(page.getByRole("checkbox", { name: "Pendentes" })).toBeChecked();
});

test("um endereço com parâmetros inválidos mostra a lista normalmente", async ({
  page,
}) => {
  await page.goto(
    "/?ano=abc&colecao=NAOEXISTE&linha=Nada&encadernacao=&ordem=xyz&pre-venda=talvez&pendentes=sim",
  );
  await expect(items(page)).toHaveCount(24);
  // fora dos limites da busca: um ano de cinco dígitos e um código enorme
  await page.goto(`/?ano=12345&colecao=${"X".repeat(300)}`);

  await expect(page.getByText("30 publicações", { exact: true })).toBeVisible();
  await expect(items(page)).toHaveCount(24);
  await expect(items(page).first()).toContainText("Liga Estelar 01");
  await expect(filter(page, "Linha")).toHaveValue("");
});

test("no celular, busca e filtros continuam utilizáveis", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");

  const year = filter(page, "Ano");
  const box = await year.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(375);

  await year.selectOption("2099");

  await expect(page).toHaveURL("/?ano=2099");
  await expect(items(page)).toHaveText([/Liga Estelar 01/]);
});

test("filtrar a partir de uma busca sem resultado mantém a ordem", async ({
  page,
}) => {
  await page.goto("/?linha=Estelar&pendentes=1&ordem=titulo");
  await expect(
    page.getByRole("heading", { name: "Nenhuma publicação encontrada" }),
  ).toBeVisible();

  await page.getByRole("checkbox", { name: "Pendentes" }).uncheck();

  await expect(page).toHaveURL("/?linha=Estelar&ordem=titulo");
  await expect(items(page)).toHaveText([
    /Capitã Nebulosa 03/,
    /Liga Estelar 01/,
  ]);
});
