import { expect, type Locator, type Page, test } from "@playwright/test";
import { startSignedIn } from "../support/catalog";

test.beforeEach(startSignedIn);

/** "Publicações" filtrada por Crônicas de Vidro (25 números), na ordem do número. */
const CRONICAS = "/?colecao=CRVID&ordem=numero";

/** Toca no botão e espera a resposta da API que ele chama. */
async function clickAndWait(page: Page, button: Locator, api: string) {
  await Promise.all([
    page.waitForResponse((response) => response.url().includes(api)),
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

test('acompanhar com "Só as próximas" põe só os números seguintes na Lista de desejos, e o botão vira "Deixar de acompanhar"', async ({
  page,
}) => {
  await page.goto(CRONICAS);
  await clickAndWait(
    page,
    card(page, "Publicações encontradas", "Crônicas de Vidro 23").getByRole(
      "button",
      { name: "Tenho" },
    ),
    "/api/collection",
  );

  await page.getByRole("button", { name: "Acompanhar coleção" }).click();
  await clickAndWait(
    page,
    page.getByRole("menuitem", { name: /Só as próximas/ }),
    "/api/followed-collections",
  );

  await expect(
    page.getByText(
      "Acompanhando Crônicas de Vidro: 2 números entraram na Lista de desejos",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Deixar de acompanhar" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Deixar de acompanhar" }),
  ).toBeVisible();

  await page.goto("/lista-de-desejos");
  await expect(
    page
      .getByRole("list", { name: "Itens da sua lista de desejos" })
      .getByRole("listitem")
      .getByRole("link"),
  ).toHaveText(["Crônicas de Vidro 24", "Crônicas de Vidro 25"]);
});

test('na página da Publication, "Mais de" acompanha a coleção, e deixar de acompanhar mantém os desejos', async ({
  page,
}) => {
  await page.goto(CRONICAS);
  await card(page, "Publicações encontradas", "Crônicas de Vidro 01")
    .getByRole("link")
    .click();
  const more = page.getByRole("region", { name: "Mais de Crônicas de Vidro" });
  await expect(more).toBeVisible();

  await more.getByRole("button", { name: "Acompanhar coleção" }).click();
  await clickAndWait(
    page,
    page.getByRole("menuitem", { name: /Todas que faltam/ }),
    "/api/followed-collections",
  );
  await expect(
    page.getByText(
      "Acompanhando Crônicas de Vidro: 25 números entraram na Lista de desejos",
    ),
  ).toBeVisible();

  await clickAndWait(
    page,
    more.getByRole("button", { name: "Deixar de acompanhar" }),
    "/api/followed-collections",
  );
  await expect(
    page.getByText("Você deixou de acompanhar Crônicas de Vidro."),
  ).toBeVisible();
  await expect(
    more.getByRole("button", { name: "Acompanhar coleção" }),
  ).toBeVisible();

  await page.goto("/lista-de-desejos");
  await expect(page.getByText("25 itens", { exact: true })).toBeVisible();
});

test('o Visitor não vê "Acompanhar coleção"', async ({ page, context }) => {
  await context.clearCookies();
  await page.goto(CRONICAS);

  await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Publicações encontradas" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Acompanhar coleção" }),
  ).toHaveCount(0);
});

test('"Próxima compra" mostra o menor número desejado de uma coleção acompanhada', async ({
  page,
}) => {
  await page.goto(CRONICAS);
  await clickAndWait(
    page,
    card(page, "Publicações encontradas", "Crônicas de Vidro 01").getByRole(
      "button",
      { name: "Tenho" },
    ),
    "/api/collection",
  );
  await page.getByRole("button", { name: "Acompanhar coleção" }).click();
  await clickAndWait(
    page,
    page.getByRole("menuitem", { name: /Todas que faltam/ }),
    "/api/followed-collections",
  );
  await expect(
    page.getByRole("button", { name: "Deixar de acompanhar" }),
  ).toBeVisible();

  await page.goto("/lista-de-desejos");
  await page.getByRole("checkbox", { name: "Próxima compra" }).check();

  await expect(page).toHaveURL("/lista-de-desejos?proxima-compra=sim");
  await expect(
    page
      .getByRole("list", { name: "Itens da sua lista de desejos" })
      .getByRole("listitem")
      .getByRole("link"),
  ).toHaveText(["Crônicas de Vidro 02"]);
  // no filtro da coleção, a acompanhada fica no grupo "Acompanhadas"
  await expect(
    page.locator('optgroup[label="Acompanhadas"] option'),
  ).toHaveText(["Crônicas de Vidro"]);
});

test('"Próxima compra" vale também para uma coleção que não se acompanha', async ({
  page,
}) => {
  await page.goto(CRONICAS);
  for (const title of ["Crônicas de Vidro 05", "Crônicas de Vidro 03"]) {
    await clickAndWait(
      page,
      card(page, "Publicações encontradas", title).getByRole("button", {
        name: "Quero",
      }),
      "/api/wishlist",
    );
  }

  await page.goto("/lista-de-desejos?proxima-compra=sim");

  await expect(
    page
      .getByRole("list", { name: "Itens da sua lista de desejos" })
      .getByRole("listitem")
      .getByRole("link"),
  ).toHaveText(["Crônicas de Vidro 03"]);
});

test('"Tenho" no segundo número de uma coleção sugere acompanhá-la, e "Acompanhar" abre a escolha', async ({
  page,
}) => {
  await page.goto(CRONICAS);
  for (const title of ["Crônicas de Vidro 01", "Crônicas de Vidro 02"]) {
    await clickAndWait(
      page,
      card(page, "Publicações encontradas", title).getByRole("button", {
        name: "Tenho",
      }),
      "/api/collection",
    );
  }

  await expect(page.getByText("Acompanhar Crônicas de Vidro?")).toBeVisible();
  await page.getByRole("button", { name: "Acompanhar", exact: true }).click();

  const choice = page.getByRole("dialog", {
    name: "Acompanhar Crônicas de Vidro",
  });
  await expect(
    choice.getByRole("button", { name: /Todas que faltam/ }),
  ).toBeVisible();
  await clickAndWait(
    page,
    choice.getByRole("button", { name: /Só as próximas/ }),
    "/api/followed-collections",
  );

  await expect(choice).toHaveCount(0);
  await expect(
    page.getByText(
      "Acompanhando Crônicas de Vidro: 23 números entraram na Lista de desejos",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Deixar de acompanhar" }),
  ).toBeVisible();
});
