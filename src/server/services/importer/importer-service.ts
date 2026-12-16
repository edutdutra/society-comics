import { MongoServerError, type ObjectId } from "mongodb";
import {
  AppError,
  type ErrorCode,
  ValidationError,
  validate,
} from "@/server/errors";
import { createLogger } from "@/server/log";
import type { NewDocument } from "@/server/repositories/base-repository";
import type { IssueRepository } from "@/server/repositories/issue-repository";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { SeriesRepository } from "@/server/repositories/series-repository";
import {
  type ImportRecord,
  ImportRecordSchema,
} from "@/server/schemas/importer/import-record";
import type { IssueRef } from "@/server/schemas/models/issue";
import type { Publication } from "@/server/schemas/models/publication";
import type { SeriesRef } from "@/server/schemas/models/series";
import {
  type IssueCandidate,
  OriginalContentParser,
} from "@/server/services/importer/original-content-parser";

const log = createLogger("importer");

/** Código do Mongo para violação de índice único. */
const DUPLICATE_KEY = 11000;

export type ImporterDeps = {
  series: SeriesRepository;
  issues: IssueRepository;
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

/** Uma Series citada no "Conteúdo original". Sem `id`, ainda não existe e será criada. */
export type PlannedSeries = {
  id?: ObjectId;
  key: string;
  title: string;
  startYear: number | null;
};

/** Uma Issue citada no "Conteúdo original", a criar se ainda não existir. */
export type PlannedIssue = { series: PlannedSeries; number: string | null };

/** Uma Publication a importar, com o "Conteúdo original" já interpretado. */
export type PlannedPublication = {
  record: ImportRecord;
  originalContent: Publication["originalContent"];
  /** Na ordem do texto, sem repetição. */
  contents: PlannedIssue[];
  pending: boolean;
};

export type ImportPlan = {
  source: string;
  url: string;
  /** Registros que a fonte devolveu, antes de validar e tirar duplicatas. */
  found: number;
  existing: PublicationRef[];
  toImport: PlannedPublication[];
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

/** O que uma execução já gravou, pela chave da Series e da Issue. */
type SavedCatalog = {
  series: Map<string, SeriesRef>;
  issues: Map<string, IssueRef>;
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
      toImport: await this.interpret(
        records.filter((record) => !existingSkus.has(record.sku)),
      ),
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

    const saved: SavedCatalog = { series: new Map(), issues: new Map() };
    for (const planned of plan.toImport) {
      const { record } = planned;
      try {
        // Series e Issues antes da Publication: ela nunca aponta para uma Issue que não existe
        const contents = await this.saveContents(planned.contents, saved);
        const publication = await this.deps.publications.create(
          this.toPublication(planned, contents),
        );
        this.addToReport(report, publication);
      } catch (error) {
        if (this.isDuplicateSku(error)) {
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
  private toPublication(
    { record, originalContent, pending }: PlannedPublication,
    contents: IssueRef[],
  ): NewDocument<Publication> {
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
      contents,
      originalContent,
      pending,
      missingFields: record.missingFields,
    };
  }

  /**
   * Interpreta o "Conteúdo original" de cada registro e resolve as Series
   * citadas pela chave. Só lê o banco.
   */
  private async interpret(
    records: ImportRecord[],
  ): Promise<PlannedPublication[]> {
    const parsed = records.map((record) => ({
      record,
      ...OriginalContentParser.parse(record.originalContentHtml),
    }));
    const keys = parsed.flatMap(({ candidates }) =>
      candidates.map((c) =>
        OriginalContentParser.seriesKey(c.title, c.startYear),
      ),
    );
    const known = new Map(
      (await this.deps.series.findByKeys([...new Set(keys)])).map((series) => [
        series.key,
        series,
      ]),
    );

    return parsed.map(({ record, text, candidates, unparsed }) => {
      const contents = this.plannedIssues(candidates, known);
      return {
        record,
        originalContent: { text, unparsed },
        contents,
        pending: unparsed.length > 0 || contents.length === 0,
      };
    });
  }

  /** As Issues candidatas com a Series resolvida, na ordem do texto e sem repetição. */
  private plannedIssues(
    candidates: IssueCandidate[],
    known: Map<string, SeriesRef & { key: string }>,
  ): PlannedIssue[] {
    const issues = new Map<string, PlannedIssue>();
    for (const { title, startYear, number } of candidates) {
      const key = OriginalContentParser.seriesKey(title, startYear);
      const issueKey = this.issueKey(key, number);
      if (issues.has(issueKey)) continue;
      const existing = known.get(key);
      const series: PlannedSeries = existing
        ? {
            id: existing._id,
            key,
            title: existing.title,
            startYear: existing.startYear,
          }
        : { key, title, startYear };
      issues.set(issueKey, { series, number });
    }
    return [...issues.values()];
  }

  /**
   * Garante que as Series e as Issues existem, e devolve as cópias que a
   * Publication embute, tiradas dos documentos gravados (ADR 0004).
   * `saved` guarda o que esta execução já gravou, para não repetir.
   */
  private async saveContents(
    contents: PlannedIssue[],
    saved: SavedCatalog,
  ): Promise<IssueRef[]> {
    const refs: IssueRef[] = [];
    for (const { series: planned, number } of contents) {
      const series = await this.saveSeries(planned, saved);
      const issueKey = this.issueKey(planned.key, number);
      let ref = saved.issues.get(issueKey);
      if (!ref) {
        const issue = await this.deps.issues.upsert(
          { "series._id": series._id, number },
          { number, series },
        );
        ref = {
          issueId: issue._id,
          number: issue.number,
          series: issue.series,
        };
        saved.issues.set(issueKey, ref);
      }
      refs.push(ref);
    }
    return refs;
  }

  private async saveSeries(
    { key, title, startYear }: PlannedSeries,
    saved: SavedCatalog,
  ): Promise<SeriesRef> {
    const cached = saved.series.get(key);
    if (cached) return cached;
    const series = await this.deps.series.upsert(
      { key },
      { key, title, startYear, aliases: [] },
    );
    const ref = {
      _id: series._id,
      title: series.title,
      startYear: series.startYear,
    };
    saved.series.set(key, ref);
    return ref;
  }

  /** Identifica uma Issue nesta importação: a chave da Series mais o número. */
  private issueKey(seriesKey: string, number: string | null): string {
    return `${seriesKey}#${number ?? ""}`;
  }

  /**
   * Se o erro é a trava do índice único de SKU das Publications. Outra
   * chave duplicada (de uma Series ou Issue) é falha, não "já existe".
   */
  private isDuplicateSku(error: unknown): boolean {
    return (
      error instanceof MongoServerError &&
      error.code === DUPLICATE_KEY &&
      error.keyPattern?.["source.sku"] !== undefined
    );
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
