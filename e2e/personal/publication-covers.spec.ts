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
