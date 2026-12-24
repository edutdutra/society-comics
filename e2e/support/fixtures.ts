import { ObjectId } from "mongodb";
import type { NewPublication } from "@/server/repositories/publication-repository";
import type { Issue, IssueRef } from "@/server/schemas/models/issue";
import type { Series, SeriesRef } from "@/server/schemas/models/series";
import { OriginalContentParser } from "@/server/services/importer/original-content-parser";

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
  overrides: Partial<NewPublication>,
): NewPublication {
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

/**
 * As Series e as Issues citadas em `contents`, como o importador as grava.
 * Entram no banco com estes ids, que as cópias nas Publications já levam.
 */
export const SERIES: Series[] = [];
export const ISSUES: Issue[] = [];

const SAVED_AT = new Date("2026-01-01T12:00:00Z");

const GUARDIOES = series("Guardiões da Aurora", 2020);
const NEBULOSA = series("Capitã Nebulosa", 2024);
const ESPECIAL = series("Nebulosa Especial", null);

/** Os campos que o repositório preencheria. */
function managed() {
  return {
    _id: new ObjectId(),
    createdAt: SAVED_AT,
    updatedAt: SAVED_AT,
    deletedAt: null,
  };
}

function series(title: string, startYear: number | null): SeriesRef {
  const key = OriginalContentParser.seriesKey(title, startYear);
  const doc = { ...managed(), key, title, startYear, aliases: [] };
  SERIES.push(doc);
  return { _id: doc._id, title, startYear };
}

/**
 * Uma Issue reunida na Publication; `number` `null` é uma Issue sem número.
 * A mesma Issue em duas Publications é um documento só.
 */
function issue(seriesRef: SeriesRef, number: string | null): IssueRef {
  let doc = ISSUES.find(
    (saved) =>
      saved.series._id.equals(seriesRef._id) && saved.number === number,
  );
  if (!doc) {
    doc = { ...managed(), number, series: seriesRef };
    ISSUES.push(doc);
  }
  return { issueId: doc._id, number, series: seriesRef };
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

export const PUBLICATIONS: NewPublication[] = [
  publication("LIGES001", {
    title: "Liga Estelar 01",
    releaseDate: "2099-03-01",
    isPreSale: true,
    publisherCollection: { code: "LIGES", name: "Liga Estelar", number: "1" },
    // a mesma Issue da Capitã Nebulosa 03, para a busca por ela achar as duas
    contents: [issue(NEBULOSA, "5")],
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
    // a fonte da Panini dá a editora
    source: {
      name: "panini",
      code: "CANEB003",
      sku: "CANEB003",
      kind: "regular",
      url: "https://loja.e2e.test/caneb003",
    },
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
    // a fonte não entregou a capa: a página oferece o Backfill
    missingFields: ["coverUrl"],
  }),
  ...FILLERS,
];
