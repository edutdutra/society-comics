import { expect, test } from "@playwright/test";

test("a página inicial abre em pt-BR, com o cabeçalho do app", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Society Comics");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  const header = page.getByRole("banner");
  await expect(
    header.getByRole("link", { name: "Society Comics" }),
  ).toHaveAttribute("href", "/");
  await expect(
    header.getByRole("searchbox", { name: "Buscar publicações" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Publicações" }),
  ).toBeVisible();
});

test("a busca do cabeçalho leva às Publicações com o texto no endereço", async ({
  page,
}) => {
  await page.goto("/");

  const search = page.getByRole("searchbox", { name: "Buscar publicações" });
  await search.fill("batman 45");
  await search.press("Enter");

  await expect(page).toHaveURL("/?busca=batman+45");
});

test.describe("tema", () => {
  for (const [scheme, background, foreground, card] of [
    ["light", "rgb(245, 245, 244)", "rgb(28, 25, 23)", "rgb(255, 255, 255)"],
    ["dark", "rgb(28, 25, 23)", "rgb(250, 250, 249)", "rgb(41, 37, 36)"],
  ] as const) {
    test(`segue a preferência do sistema: ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/");

      const body = page.locator("body");
      await expect(body).toHaveCSS("background-color", background);
      await expect(body).toHaveCSS("color", foreground);
      // campos têm o fundo dos cartões
      await expect(
        page.getByRole("searchbox", { name: "Buscar publicações" }),
      ).toHaveCSS("background-color", card);
    });
  }
});

test("usa Inter no texto e Space Grotesk nos títulos", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator("body")).toHaveCSS("font-family", /Inter/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS(
    "font-family",
    /Space Grotesk/,
  );
});

test("no celular, o cabeçalho cabe na tela e a busca continua utilizável", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");

  const search = page.getByRole("searchbox", { name: "Buscar publicações" });
  await expect(search).toBeVisible();
  const box = await search.boundingBox();
  expect(box?.width).toBeGreaterThan(250);
  expect(box?.height).toBeGreaterThanOrEqual(44);
  // abaixo de 16px, o iOS dá zoom na página ao focar o campo
  await expect(search).toHaveCSS("font-size", "16px");
  const scrollWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(scrollWidth).toBeLessThanOrEqual(375);
});
