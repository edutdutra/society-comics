import { expect, type Page, test } from "@playwright/test";
import { SUPPORT_PORT } from "./support/fixtures";

/** O valor do dado com este rótulo, na lista de dados da Publication. */
const fact = (page: Page, label: string) =>
  page.locator("dl > div").filter({ hasText: label }).locator("dd");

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
  await expect(fact(page, "Lançamento")).toHaveText("15 de novembro de 2026");
  await expect(fact(page, "Páginas")).toHaveText("196");
  await expect(fact(page, "Encadernação")).toHaveText("Capa dura");
  await expect(fact(page, "Autores")).toHaveText("Ana Lima e Bruno Reis");
  await expect(fact(page, "Coleção da editora")).toHaveText("Capitã Nebulosa");
  await expect(fact(page, "Número na coleção")).toHaveText("3");
  await expect(fact(page, "Linha editorial")).toHaveText("Estelar");
  await expect(page.getByText("R$")).toHaveCount(0);
});

test("as edições originais aparecem na ordem da Publication, com link para a busca", async ({
  page,
}) => {
  await openFromList(page, "Capitã Nebulosa 03");

  const issues = page
    .getByRole("region", { name: "Edições originais" })
    .getByRole("link");
  await expect(issues).toHaveText([
    "Capitã Nebulosa (2024) #5",
    "Nebulosa Especial",
    "Capitã Nebulosa (2024) #4",
  ]);
  await expect(issues.first()).toHaveAttribute(
    "href",
    "/?busca=Capit%C3%A3+Nebulosa+%282024%29+5",
  );
  await expect(issues.nth(1)).toHaveAttribute(
    "href",
    "/?busca=Nebulosa+Especial",
  );
});

test("clicar numa edição original leva à busca por ela", async ({ page }) => {
  await openFromList(page, "Capitã Nebulosa 03");

  await page
    .getByRole("region", { name: "Edições originais" })
    .getByRole("link", { name: "Capitã Nebulosa (2024) #5" })
    .click();

  await expect(page).toHaveURL("/?busca=Capit%C3%A3+Nebulosa+%282024%29+5");
  const items = page
    .getByRole("list", { name: "Publicações encontradas" })
    .getByRole("listitem");
  await expect(items).toHaveText([/Liga Estelar 01/, /Capitã Nebulosa 03/]);
  await expect(items.first()).toContainText("Contém Capitã Nebulosa (2024) #5");
});

test("um dado ausente aparece como não informado", async ({ page }) => {
  await openFromList(page, "Ecos do Silêncio 02");

  for (const label of [
    "Páginas",
    "Encadernação",
    "Autores",
    "Coleção da editora",
    "Número na coleção",
    "Linha editorial",
  ]) {
    await expect(fact(page, label)).toHaveText("não informado");
  }
  await expect(
    page.getByRole("region", { name: "Edições originais" }),
  ).toContainText("Nenhuma edição original identificada.");
});

test("tocar numa capa variante a mostra no lugar da principal", async ({
  page,
}) => {
  await openFromList(page, "Capitã Nebulosa 03");
  const cover = page.getByRole("img", { name: "Capa de Capitã Nebulosa 03" });
  const covers = page.getByRole("group", { name: "Capas" });
  await expect(cover).toHaveAttribute(
    "src",
    `http://localhost:${SUPPORT_PORT}/capas/caneb003.svg`,
  );
  await expect(covers.getByRole("button", { name: "Capa 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await covers.getByRole("button", { name: "Capa 2" }).click();

  await expect(cover).toHaveAttribute(
    "src",
    `http://localhost:${SUPPORT_PORT}/capas/caneb003v.svg`,
  );
  await expect(covers.getByRole("button", { name: "Capa 2" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // a terceira não tem imagem: a capa padrão toma o lugar
  await covers.getByRole("button", { name: "Capa 3" }).click();
  await expect(
    page
      .locator("[data-slot=featured-cover]")
      .getByRole("img", { name: "Capa indisponível" }),
  ).toBeVisible();
});

test("há um link para o produto na loja, que abre em outra aba", async ({
  page,
}) => {
  await openFromList(page, "Capitã Nebulosa 03");

  const store = page.getByRole("link", { name: "Ver na loja" });
  await expect(store).toHaveAttribute("href", "https://loja.e2e.test/caneb003");
  await expect(store).toHaveAttribute("target", "_blank");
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
