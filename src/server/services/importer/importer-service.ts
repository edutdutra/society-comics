import { MongoServerError } from "mongodb";
import { HtmlUtils } from "@/lib/html-utils";
import {
  AppError,
  type ErrorCode,
  ValidationError,
  validate,
} from "@/server/errors";
import { createLogger } from "@/server/log";
import type { NewDocument } from "@/server/repositories/base-repository";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import {
  type ImportRecord,
  ImportRecordSchema,
} from "@/server/schemas/importer/import-record";
import type { Publication } from "@/server/schemas/models/publication";

const log = createLogger("importer");

/** Código do Mongo para violação de índice único. */
const DUPLICATE_KEY = 11000;

export type ImporterDeps = {
  publications: PublicationRepository;
  /** Relógio injetável para os testes. */
  now?: () => Date;
};

type PublicationRef = { sku: string; title: string };

/** Um produto que não pôde ser importado, com o código do motivo. */
export type ImportFailure = {
  sku?: string;
  title?: string;
  code: ErrorCode;
  fields?: Record<string, string>;
};

export type ImportPlan = {
  source: string;
  url: string;
  /** Registros que a fonte devolveu, antes de validar e tirar duplicatas. */
  found: number;
  existing: PublicationRef[];
  toImport: { record: ImportRecord }[];
  failures: ImportFailure[];
};

export type ImportReport = {
  created: PublicationRef[];
  existing: PublicationRef[];
  /** Pending Publications criadas agora, com os trechos não interpretados. */
  pending: (PublicationRef & { unparsed: string[] })[];
  preSale: (PublicationRef & { releaseDate: string | null })[];
  missingFields: (PublicationRef & { fields: string[] })[];
  failures: ImportFailure[];
};

/**
 * Base de todo importador do Catalog. A classe base conduz o fluxo
 * (plan → confirmação de quem chama → execute); cada fonte é uma classe
 * filha que só sabe buscar os produtos e convertê-los em `ImportRecord`.
 */
export abstract class ImporterService {
  abstract readonly source: string;

  constructor(protected readonly deps: ImporterDeps) {}

  /** Se este importador sabe ler a URL. */
  abstract canHandle(url: URL): boolean;

  /** Toda a conversa com a fonte. Um erro aqui aborta a importação. */
  protected abstract fetchRecords(url: URL): Promise<unknown[]>;

  /** Busca na fonte e decide o que importar. Não grava nada. */
  async plan(url: URL): Promise<ImportPlan> {
    const raw = await this.fetchRecords(url);
    const failures: ImportFailure[] = [];
    const valid: ImportRecord[] = [];
    for (const item of raw) {
      try {
        valid.push(validate(ImportRecordSchema, item));
      } catch (error) {
        if (!(error instanceof ValidationError)) throw error;
        failures.push({
          ...this.identify(item),
          code: error.code,
          fields: error.fields,
        });
      }
    }
    const records = this.uniqueBySku(valid);

    const existingSkus = await this.deps.publications.findExistingSkus(
      this.source,
      records.map((record) => record.sku),
    );

    return {
      source: this.source,
      url: url.href,
      found: raw.length,
      existing: records
        .filter((record) => existingSkus.has(record.sku))
        .map((record) => this.refOf(record)),
      toImport: records
        .filter((record) => !existingSkus.has(record.sku))
        .map((record) => ({ record })),
      failures,
    };
  }

  /** Grava o que o plano decidiu importar. Só fala com o banco. */
  async execute(plan: ImportPlan): Promise<ImportReport> {
    const report: ImportReport = {
      created: [],
      existing: [...plan.existing],
      pending: [],
      preSale: [],
      missingFields: [],
      failures: [...plan.failures],
    };

    for (const { record } of plan.toImport) {
      try {
        const publication = await this.deps.publications.create(
          this.toPublication(record),
        );
        this.addToReport(report, publication);
      } catch (error) {
        if (error instanceof MongoServerError && error.code === DUPLICATE_KEY) {
          // outra importação gravou este SKU depois do plano
          report.existing.push(this.refOf(record));
          continue;
        }
        log.error(`falha ao gravar ${this.source} ${record.sku}`, error);
        report.failures.push({
          ...this.refOf(record),
          code: error instanceof AppError ? error.code : "internal_error",
          ...(error instanceof ValidationError && { fields: error.fields }),
        });
      }
    }

    return report;
  }

  /**
   * Só monta o documento: quem o valida contra o `PublicationSchema` é o
   * `publications.create`, antes de gravar. Um documento inválido vira
   * falha no relatório, em `execute`.
   */
  private toPublication(record: ImportRecord): NewDocument<Publication> {
    const now = this.now();
    return {
      source: {
        name: this.source,
        sku: record.sku,
        urlKey: record.urlKey,
        collection: record.sourceCollection ?? null,
        collectionNumber: record.sourceCollectionNumber ?? null,
      },
      isbn: record.isbn ?? null,
      title: record.title,
      pages: record.pages ?? null,
      binding: record.binding ?? null,
      releaseDate: record.releaseDate ?? null,
      authors: record.authors,
      editorial: record.editorial ?? null,
      isPreSale: record.isPreSale,
      coverUrl: record.coverUrl ?? null,
      prices: record.price ? [{ ...record.price, seenAt: now }] : [],
      originalContent: {
        text:
          record.originalContentHtml === undefined
            ? null
            : HtmlUtils.toText(record.originalContentHtml),
        unparsed: [],
      },
      pending: true,
      missingFields: record.missingFields,
    };
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }

  private addToReport(report: ImportReport, publication: Publication) {
    const ref = { sku: publication.source.sku, title: publication.title };
    report.created.push(ref);
    if (publication.pending) {
      report.pending.push({
        ...ref,
        unparsed: publication.originalContent.unparsed,
      });
    }
    if (publication.isPreSale) {
      report.preSale.push({ ...ref, releaseDate: publication.releaseDate });
    }
    if (publication.missingFields.length > 0) {
      report.missingFields.push({ ...ref, fields: publication.missingFields });
    }
  }

  /** A fonte pode repetir um produto (ex.: entre páginas); vale o primeiro. */
  private uniqueBySku(records: ImportRecord[]): ImportRecord[] {
    const seen = new Set<string>();
    return records.filter((record) => {
      if (seen.has(record.sku)) return false;
      seen.add(record.sku);
      return true;
    });
  }

  /** O que dá para aproveitar de um registro inválido para identificá-lo. */
  private identify(item: unknown): Pick<ImportFailure, "sku" | "title"> {
    const { sku, title } = (item ?? {}) as Record<string, unknown>;
    return {
      sku: typeof sku === "string" && sku ? sku : undefined,
      title: typeof title === "string" && title ? title : undefined,
    };
  }

  private refOf(record: ImportRecord): PublicationRef {
    return { sku: record.sku, title: record.title };
  }
}
