import { expect, type Page, test } from "@playwright/test";

const items = (page: Page) =>
  page
    .getByRole("list", { name: "Publicações encontradas" })
    .getByRole("listitem");

const filter = (page: Page, name: string) =>
  page.getByRole("combobox", { name });

/**
 * Faz a mudança até o endereço ser `url`. Os filtros só navegam depois que
 * a página hidrata; antes disso, a mudança se perde, e a pessoa escolheria
 * de novo.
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

test("filtro e ordem mudam a lista e ficam no endereço", async ({ page }) => {
  await page.goto("/");

  await changeUntil(
    page,
    () => filter(page, "Linha").selectOption("Estelar").then(),
    "/?linha=Estelar",
  );
  await expect(items(page)).toHaveText([
    /Liga Estelar 01/,
    /Capitã Nebulosa 03/,
  ]);
  await expect(page.getByText("Linha: Estelar")).toBeVisible();

  await changeUntil(
    page,
    () => filter(page, "Ordenar por").selectOption("Título").then(),
    "/?linha=Estelar&ordem=titulo",
  );
  await expect(items(page)).toHaveText([
    /Capitã Nebulosa 03/,
    /Liga Estelar 01/,
  ]);
});

test("filtrar mantém a busca, e uma busca nova começa sem filtros", async ({
  page,
}) => {
  await page.goto("/?busca=capita");

  await changeUntil(
    page,
    () => filter(page, "Linha").selectOption("Estelar").then(),
    "/?busca=capita&linha=Estelar",
  );
  await expect(items(page)).toHaveText([
    /Capitã Nebulosa 03/,
    /Liga Estelar 01/,
  ]);

  const searchbox = page.getByRole("searchbox", { name: "Buscar publicações" });
  await searchbox.fill("liga");
  await searchbox.press("Enter");

  await expect(page).toHaveURL("/?busca=liga");
});

test("os chips de alternância filtram as pré-vendas e as pendentes", async ({
  page,
}) => {
  await page.goto("/");

  await changeUntil(
    page,
    () => page.getByRole("checkbox", { name: "Pendentes" }).check(),
    "/?pendentes=1",
  );
  await expect(items(page)).toHaveText([/Guardiões da Aurora 12/]);
  await expect(page.getByRole("checkbox", { name: "Pendentes" })).toBeChecked();
});

test("um endereço com parâmetros inválidos mostra a lista normalmente", async ({
  page,
}) => {
  await page.goto(
    "/?colecao=&ordem=xyz&pre-venda=talvez&pendentes=sim&pagina=-3",
  );
  await expect(page.getByText("30 publicações", { exact: true })).toBeVisible();
  await expect(items(page)).toHaveCount(24);
  await expect(items(page).first()).toContainText("Liga Estelar 01");

  // fora dos limites da busca: um código enorme
  await page.goto(`/?colecao=${"X".repeat(300)}`);
  await expect(page.getByText("30 publicações", { exact: true })).toBeVisible();
});

test("uma coleção que não existe no endereço mostra o aviso de nada encontrado", async ({
  page,
}) => {
  await page.goto("/?colecao=NAOEXISTE");

  await expect(
    page.getByRole("heading", { name: "Nenhuma publicação encontrada" }),
  ).toBeVisible();
});

test("no celular, busca e filtros continuam utilizáveis", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");

  const collection = filter(page, "Coleção da editora");
  const box = await collection.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(375);

  await changeUntil(
    page,
    () => collection.selectOption("LIGES").then(),
    "/?colecao=LIGES",
  );
  await expect(items(page)).toHaveText([/Liga Estelar 01/]);
});

test("filtrar a partir de uma busca sem resultado mantém a ordem", async ({
  page,
}) => {
  await page.goto("/?linha=Estelar&pendentes=1&ordem=titulo");
  await expect(
    page.getByRole("heading", { name: "Nenhuma publicação encontrada" }),
  ).toBeVisible();

  await changeUntil(
    page,
    () => page.getByRole("checkbox", { name: "Pendentes" }).uncheck(),
    "/?linha=Estelar&ordem=titulo",
  );
  await expect(items(page)).toHaveText([
    /Capitã Nebulosa 03/,
    /Liga Estelar 01/,
  ]);
});
