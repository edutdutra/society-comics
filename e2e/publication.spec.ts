import { expect, type Page, test } from "@playwright/test";
import { signIn } from "./support/catalog";
import { SUPPORT_PORT } from "./support/fixtures";

/** O valor do dado com este rótulo, na lista de dados da Publication. */
const fact = (page: Page, label: string) =>
  page
    .locator("dl > div")
    .filter({ has: page.locator("dt").getByText(label, { exact: true }) })
    .locator("dd");

/** Abre a Publication pelo cartão dela na lista. */
async function openFromList(page: Page, title: string) {
  await page.goto("/");
  await page
    .getByRole("list", { name: "Publicações encontradas" })
    .getByRole("link", { name: new RegExp(title) })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
}

test("abrir uma Publication da lista mostra os dados dela, sem preço", async ({
  page,
}) => {
  await openFromList(page, "Capitã Nebulosa 03");

  await expect(page).toHaveURL(/\/publicacoes\/[\da-f]{24}$/);
  await expect(fact(page, "Editora")).toHaveText("Panini");
  await expect(fact(page, "Editora original")).toHaveText("Estelar");
  await expect(fact(page, "Autores")).toHaveText("Ana Lima e Bruno Reis");
  await expect(fact(page, "Coleção da editora")).toHaveText("Capitã Nebulosa");
  await expect(fact(page, "Número na coleção")).toHaveText("3");
  await expect(page.getByText("R$")).toHaveCount(0);
});

test("as edições originais aparecem em texto, na ordem da Publication", async ({
  page,
}) => {
  await openFromList(page, "Capitã Nebulosa 03");

  const issues = page.getByRole("region", { name: "Edições originais" });
  await expect(issues.getByRole("listitem")).toHaveText([
    "Capitã Nebulosa (2024) #5",
    "Nebulosa Especial",
    "Capitã Nebulosa (2024) #4",
  ]);
  await expect(issues.getByRole("link")).toHaveCount(0);
});

test("um dado ausente aparece como não informado", async ({ page }) => {
  await openFromList(page, "Ecos do Silêncio 02");

  for (const label of [
    "Autores",
    "Coleção da editora",
    "Número na coleção",
    "Editora",
    "Editora original",
  ]) {
    await expect(fact(page, label)).toHaveText("não informado");
  }
  await expect(
    page.getByRole("region", { name: "Edições originais" }),
  ).toContainText("Nenhuma edição original identificada.");
});

test("tocar numa capa variante a abre ampliada", async ({ page }) => {
  await openFromList(page, "Capitã Nebulosa 03");
  await expect(
    page.getByRole("img", { name: "Capa de Capitã Nebulosa 03" }),
  ).toHaveAttribute(
    "src",
    `http://localhost:${SUPPORT_PORT}/capas/caneb003.svg`,
  );
  const variants = page.getByRole("region", { name: "Capas variantes" });

  await variants
    .getByRole("button", { name: "Capa variante 1 de Capitã Nebulosa 03" })
    .click();

  const dialog = page.getByRole("dialog", {
    name: "Capa variante 1 de Capitã Nebulosa 03",
  });
  await expect(dialog.getByRole("img")).toHaveAttribute(
    "src",
    `http://localhost:${SUPPORT_PORT}/capas/caneb003v.svg`,
  );
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await expect(dialog).toBeHidden();

  // a segunda não tem imagem: a capa padrão toma o lugar
  await variants
    .getByRole("button", { name: "Capa variante 2 de Capitã Nebulosa 03" })
    .click();
  await expect(
    page
      .getByRole("dialog", { name: "Capa variante 2 de Capitã Nebulosa 03" })
      .getByRole("img", { name: "Capa indisponível" }),
  ).toBeVisible();
});

test("sem capas variantes, a seção não aparece", async ({ page }) => {
  await openFromList(page, "Ecos do Silêncio 02");

  await expect(
    page.getByRole("region", { name: "Edições originais" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Capas variantes" }),
  ).toHaveCount(0);
});

test("outras da mesma coleção aparecem em cartões: a primeira, a anterior, a seguinte e a última", async ({
  page,
}) => {
  await openFromList(page, "Crônicas de Vidro 10");

  const section = page.getByRole("region", {
    name: "Mais de Crônicas de Vidro",
  });
  await expect(
    section
      .getByRole("list", { name: "Outras publicações da coleção" })
      .getByRole("listitem"),
  ).toHaveText([
    /Crônicas de Vidro 01/,
    /Crônicas de Vidro 09/,
    /Crônicas de Vidro 11/,
    /Crônicas de Vidro 25/,
  ]);
  await expect(
    section.getByRole("link", { name: "Ver toda a coleção" }),
  ).toHaveAttribute("href", "/?colecao=CRVID&ordem=numero");
});

test("sozinha na coleção, não há a seção de outras da coleção", async ({
  page,
}) => {
  await openFromList(page, "Capitã Nebulosa 03");

  await expect(page.getByRole("region", { name: /^Mais de/ })).toHaveCount(0);
});

test("com um campo faltando, a página oferece completar pela loja ao Admin", async ({
  page,
  context,
}) => {
  await signIn(context, "admin");
  await openFromList(page, "Ecos do Silêncio 02");
  const backfill = page.getByRole("button", { name: "Completar pela loja" });

  await backfill.click();

  // a fonte das Publications de teste não tem importador: a API responde o código, o toast o traduz
  await expect(
    page.getByRole("region", { name: /Notificações/ }),
  ).toContainText("Não sabemos completar publicações desta loja.");
  await expect(backfill).toBeEnabled();
});

test("com uma capa variante faltando, a página também oferece completar pela loja", async ({
  page,
  context,
}) => {
  await signIn(context, "admin");
  // a Capitã Nebulosa 03 não tem campo faltando, mas a segunda variante está sem capa
  await openFromList(page, "Capitã Nebulosa 03");

  await expect(
    page.getByRole("button", { name: "Completar pela loja" }),
  ).toBeVisible();
});

test("uma Publication completa não oferece completar pela loja", async ({
  page,
  context,
}) => {
  await signIn(context, "admin");
  await openFromList(page, "Liga Estelar 01");

  await expect(
    page.getByRole("heading", { level: 1, name: "Liga Estelar 01" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Completar pela loja" }),
  ).toHaveCount(0);
});

test("um User comum não vê completar pela loja", async ({ page, context }) => {
  await signIn(context, "member");
  await openFromList(page, "Ecos do Silêncio 02");

  await expect(page.getByRole("button", { name: "Tenho" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Completar pela loja" }),
  ).toHaveCount(0);
});

test("o Visitor vê a Publication sem as ações", async ({ page }) => {
  await openFromList(page, "Capitã Nebulosa 03");

  await expect(
    page.getByRole("region", { name: "Capas variantes" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^(Tenho|Quero)/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Completar pela loja" }),
  ).toHaveCount(0);
});

test("uma Publication pendente mostra o aviso com os trechos não interpretados", async ({
  page,
}) => {
  await openFromList(page, "Guardiões da Aurora 12");

  const notice = page.getByRole("note");
  await expect(notice).toContainText("Lista de edições incompleta");
  await expect(notice.getByRole("listitem")).toHaveText([
    "Especial de Inverno",
  ]);
});

test("uma Publication sem pendência não mostra o aviso", async ({ page }) => {
  await openFromList(page, "Capitã Nebulosa 03");

  await expect(page.getByRole("note")).toHaveCount(0);
});

test("um id inexistente ou inválido mostra a página de não encontrado", async ({
  page,
}) => {
  for (const id of ["000000000000000000000000", "nao-existe"]) {
    await page.goto(`/publicacoes/${id}`);

    await expect(
      page.getByRole("heading", { name: "Página não encontrada" }),
    ).toBeVisible();
  }
});
