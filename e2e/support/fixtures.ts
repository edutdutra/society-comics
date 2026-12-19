import { ObjectId } from "mongodb";
import type { NewDocument } from "@/server/repositories/base-repository";
import type { Publication } from "@/server/schemas/models/publication";

/**
 * As Publications dos testes e2e: inventadas e escritas à mão, sem dados
 * da Panini. São 30, para a lista ter duas páginas (24 + 6). Algumas têm
 * um caso a mostrar: pré-venda, pendente, capas variantes, capa que falha
 * e sem capa.
 */

export const SUPPORT_PORT = 3101;
export const MONGO_PORT = 27_217;
export const MONGO_DB = "society-comics-e2e";

const COVERS = `http://localhost:${SUPPORT_PORT}/capas`;

/** Uma capa que o servidor de apoio desenha; `quebrada` responde 404. */
export const coverUrl = (name: string) => `${COVERS}/${name}.svg`;

function publication(
  code: string,
  overrides: Partial<NewDocument<Publication>>,
): NewDocument<Publication> {
  return {
    source: {
      name: "e2e",
      code,
      sku: code,
      kind: "regular",
      url: `https://loja.e2e.test/${code.toLowerCase()}`,
    },
    publisherCollection: null,
    isbn: null,
    title: code,
    pages: null,
    binding: null,
    releaseDate: null,
    authors: [],
    editorial: null,
    isPreSale: false,
    coverUrl: coverUrl(code.toLowerCase()),
    variants: [],
    prices: [],
    contents: [],
    originalContent: { text: null, unparsed: [] },
    pending: false,
    missingFields: [],
    ...overrides,
  };
}

const GUARDIOES = series("Guardiões da Aurora", 2020);
const NEBULOSA = series("Capitã Nebulosa", 2024);
const ESPECIAL = series("Nebulosa Especial", null);

function series(title: string, startYear: number | null) {
  return { _id: new ObjectId(), title, startYear };
}

/** Uma Issue reunida na Publication; `number` `null` é uma Issue sem número. */
function issue(seriesRef: ReturnType<typeof series>, number: string | null) {
  return { issueId: new ObjectId(), number, series: seriesRef };
}

/** Publications de enchimento, da mais recente (`01`) para a mais antiga. */
const FILLERS = Array.from({ length: 25 }, (_, i) => {
  const n = String(i + 1).padStart(2, "0");
  return publication(`CRVID0${n}`, {
    title: `Crônicas de Vidro ${n}`,
    publisherCollection: {
      code: "CRVID",
      name: "Crônicas de Vidro",
      number: String(i + 1),
    },
    releaseDate: `2025-${String(12 - Math.floor(i / 3)).padStart(2, "0")}-${String(28 - (i % 3)).padStart(2, "0")}`,
  });
});

export const PUBLICATIONS: NewDocument<Publication>[] = [
  publication("LIGES001", {
    title: "Liga Estelar 01",
    releaseDate: "2099-03-01",
    isPreSale: true,
    publisherCollection: { code: "LIGES", name: "Liga Estelar", number: "1" },
  }),
  publication("GUAUR012", {
    title: "Guardiões da Aurora 12",
    releaseDate: "2026-11-30",
    pending: true,
    contents: [issue(GUARDIOES, "12")],
    originalContent: {
      text: "Guardiões da Aurora (2020) 12; Especial de Inverno",
      unparsed: ["Especial de Inverno"],
    },
  }),
  // a Publication com todos os dados, para a página dela
  publication("CANEB003", {
    title: "Capitã Nebulosa 03",
    releaseDate: "2026-11-15",
    pages: 196,
    binding: "Capa dura",
    authors: ["Ana Lima", "Bruno Reis"],
    editorial: "Estelar",
    publisherCollection: {
      code: "CANEB",
      name: "Capitã Nebulosa",
      number: "3",
    },
    prices: [
      {
        cents: 8990,
        currency: "BRL",
        seenAt: new Date("2026-10-01T15:00:00Z"),
      },
      {
        cents: 9490,
        currency: "BRL",
        seenAt: new Date("2026-11-10T15:00:00Z"),
      },
    ],
    variants: [
      { sku: "CANEB003V", coverUrl: coverUrl("caneb003v") },
      { sku: "CANEB003V2", coverUrl: null },
    ],
    contents: [
      issue(NEBULOSA, "5"),
      issue(ESPECIAL, null),
      issue(NEBULOSA, "4"),
    ],
  }),
  publication("SENOT005", {
    title: "Sentinela Noturno 05",
    releaseDate: "2026-11-01",
    coverUrl: coverUrl("quebrada"),
  }),
  publication("ECOSI002", {
    title: "Ecos do Silêncio 02",
    releaseDate: "2026-10-20",
    coverUrl: null,
  }),
  ...FILLERS,
];
