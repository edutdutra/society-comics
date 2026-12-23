import { expect, type Page, test } from "@playwright/test";
import { SUPPORT_PORT } from "./support/fixtures";

/** A grade de capas da página inicial. */
const grid = (page: Page) =>
  page.getByRole("list", { name: "Publicações encontradas" });

/** O cartão da Publication com este título. */
const card = (page: Page, title: string) =>
  grid(page).getByRole("listitem").filter({ hasText: title });

test("lista as Publicações, das mais recentes para as mais antigas, com os avisos e o total", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByText("30 publicações")).toBeVisible();
  await expect(grid(page).getByRole("listitem")).toHaveCount(24);
  await expect(grid(page).getByRole("listitem").first()).toContainText(
    "Liga Estelar 01",
  );
  await expect(card(page, "Liga Estelar 01")).toContainText("Pré-venda");
  // o selo do número na coleção, sem o nome dela; sem número, sem selo
  await expect(card(page, "Liga Estelar 01")).toContainText("nº 1");
  await expect(card(page, "Liga Estelar 01")).not.toContainText("·");
  await expect(card(page, "Sentinela Noturno 05")).not.toContainText("nº");
  await expect(card(page, "Guardiões da Aurora 12")).toContainText("Pendente");
  await expect(card(page, "Capitã Nebulosa 03")).toContainText("3 capas");
  // uma capa só não ganha selo
  await expect(card(page, "Crônicas de Vidro 01")).not.toContainText("capas");
});

test("as capas vêm direto do site da fonte, com carregamento preguiçoso", async ({
  page,
}) => {
  await page.goto("/");

  const cover = card(page, "Crônicas de Vidro 01").locator("img");
  await expect(cover).toHaveAttribute(
    "src",
    `http://localhost:${SUPPORT_PORT}/capas/crvid001.svg`,
  );
  await expect(cover).toHaveAttribute("loading", "lazy");
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
});

test("uma capa que falha ou que não existe dá lugar à imagem padrão, no mesmo tamanho", async ({
  page,
}) => {
  await page.goto("/");

  const loaded = card(page, "Crônicas de Vidro 01").locator(
    "[data-slot=cover]",
  );
  await expect(loaded.locator("img")).toBeVisible();
  const expected = await loaded.boundingBox();

  for (const title of ["Sentinela Noturno 05", "Ecos do Silêncio 02"]) {
    const cover = card(page, title).locator("[data-slot=cover]");
    await expect(
      cover.getByRole("img", { name: "Capa indisponível" }),
    ).toBeVisible();
    await expect(cover.locator("img")).toHaveCount(0);
    const box = await cover.boundingBox();
    expect(box?.width).toBeCloseTo(expected?.width ?? 0, 0);
    expect(box?.height).toBeCloseTo(expected?.height ?? 0, 0);
  }
});

test("a paginação avança e volta, e a página fica no endereço", async ({
  page,
}) => {
  await page.goto("/");
  const pages = page.getByRole("navigation", { name: "Páginas" });
  await expect(pages.getByRole("link", { name: "Página 1" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await pages.getByRole("link", { name: "Próxima página" }).click();

  await expect(page).toHaveURL("/?pagina=2");
  await expect(grid(page).getByRole("listitem")).toHaveCount(6);
  await expect(grid(page).getByRole("listitem").first()).toContainText(
    "Crônicas de Vidro 20",
  );
  await expect(pages.getByRole("link", { name: "Página 2" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await pages.getByRole("link", { name: "Página anterior" }).click();

  await expect(page).toHaveURL("/");
  await expect(grid(page).getByRole("listitem")).toHaveCount(24);
  await expect(grid(page).getByRole("listitem").first()).toContainText(
    "Liga Estelar 01",
  );
});

test("uma página inválida no endereço mostra a primeira", async ({ page }) => {
  for (const value of ["abc", "0", "-3", "1.5"]) {
    await page.goto(`/?pagina=${value}`);

    await expect(grid(page).getByRole("listitem").first()).toContainText(
      "Liga Estelar 01",
    );
  }
});

test("uma página além do fim avisa e leva à primeira", async ({ page }) => {
  await page.goto("/?pagina=9");

  await expect(
    page.getByRole("heading", { name: "Esta página não existe" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ir para a primeira página" }).click();

  await expect(page).toHaveURL("/");
  await expect(grid(page).getByRole("listitem")).toHaveCount(24);
});

test.describe("a grade se adapta à tela", () => {
  for (const [device, width, height, columns] of [
    ["celular em pé", 375, 667, 2],
    ["tablet deitado", 1024, 768, 4],
    ["computador", 1440, 900, 6],
  ] as const) {
    test(`${device}: ${columns} colunas`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/");

      const tracks = await grid(page).evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(" ").length,
      );
      expect(tracks).toBe(columns);
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(scrollWidth).toBeLessThanOrEqual(width);
    });
  }
});
