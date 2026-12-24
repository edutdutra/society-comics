import { MongoServerError, type ObjectId } from "mongodb";
import {
  AppError,
  type ErrorCode,
  ValidationError,
  validate,
} from "@/server/errors";
import { createLogger } from "@/server/log";
import type { IssueRepository } from "@/server/repositories/issue-repository";
import type {
  NewPublication,
  PublicationRepository,
} from "@/server/repositories/publication-repository";
import type { SeriesRepository } from "@/server/repositories/series-repository";
import {
  type BackfillResult,
  BackfillResultSchema,
} from "@/server/schemas/importer/backfill";
import {
  type ImportRecord,
  type ImportRecordKind,
  ImportRecordSchema,
} from "@/server/schemas/importer/import-record";
import type { IssueRef } from "@/server/schemas/models/issue";
import type { Publication } from "@/server/schemas/models/publication";
import type { Series, SeriesRef } from "@/server/schemas/models/series";
import {
  type IssueCandidate,
  OriginalContentParser,
} from "@/server/services/importer/original-content-parser";

const log = createLogger("importer");

/** Código do Mongo para violação de índice único. */
const DUPLICATE_KEY = 11000;

/**
 * De qual produto sai uma Publication nova, quando a fonte traz vários do
 * mesmo código-base: a capa principal, depois a reimpressão (de mesmo
 * conteúdo e mesma capa) e, por último, a variante.
 */
const KIND_PREFERENCE: ImportRecordKind[] = ["regular", "reprint", "variant"];

/**
 * Campos que a Publication mantém quando a capa principal a assume sem
 * eles: dizem respeito ao conteúdo, igual ao da variante.
 */
const KEPT_FIELDS = [
  "publisherCollection",
  "pages",
  "binding",
  "releaseDate",
  "authors",
  "editorial",
  "isPreSale",
] as const satisfies readonly (keyof Publication)[];
type KeptField = (typeof KEPT_FIELDS)[number];

/**
 * Campos que o Backfill completa direto do registro, quando faltam. O
 * "Conteúdo original" também é completado, mas à parte: ele traz as Issues
 * e o pendente junto.
 */
const BACKFILL_FIELDS = [
  ...KEPT_FIELDS,
  "isbn",
  "coverUrl",
] as const satisfies readonly (keyof Publication)[];
type BackfillField = (typeof BACKFILL_FIELDS)[number];
const ORIGINAL_CONTENT_FIELD = "originalContent";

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

/** Um parâmetro da URL que o importador não sabe aplicar e ignorou. */
export type IgnoredFilter = { param: string; value: string };

/** Uma Series citada no "Conteúdo original". Sem `id`, ainda não existe e será criada. */
export type PlannedSeries = {
  id?: ObjectId;
  key: string;
  title: string;
  startYear: number | null;
};

/** Uma Issue citada no "Conteúdo original", a criar se ainda não existir. */
export type PlannedIssue = { series: PlannedSeries; number: string | null };

/** Uma Variant a gravar, com o título do produto para o relatório. */
export type PlannedVariant = PublicationRef & { coverUrl: string | null };

/** Uma Publication a criar, antes de interpretar o "Conteúdo original". */
type NewPublicationDraft = {
  record: ImportRecord;
  /** As variantes do mesmo código-base, na ordem em que chegaram. */
  variants: PlannedVariant[];
  /**
   * Os outros produtos do mesmo código-base que são esta mesma Publication
   * (reimpressões). Entram como já existentes no relatório quando ela é
   * gravada.
   */
  others: PublicationRef[];
};

/** Uma Publication a importar, com o "Conteúdo original" já interpretado. */
export type PlannedPublication = NewPublicationDraft & {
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
  /** Com filtros ignorados, a fonte pode ter devolvido mais do que o site mostra. */
  ignoredFilters: IgnoredFilter[];
  existing: PublicationRef[];
  toImport: PlannedPublication[];
  /** Variants novas de Publications que já estão no Catalog. */
  toAddVariant: (PlannedVariant & { publicationId: ObjectId })[];
  /** Capas principais que assumem a Publication que só tinha a variante. */
  toTakeOver: (PlannedPublication & { publicationId: ObjectId })[];
  failures: ImportFailure[];
};

export type ImportReport = {
  created: PublicationRef[];
  existing: PublicationRef[];
  /** Variants gravadas agora, nas Publications novas ou nas que já existiam. */
  variantsAdded: PublicationRef[];
  /** Publications que receberam agora a capa principal. */
  takenOver: PublicationRef[];
  /** Pending Publications criadas ou assumidas agora, com os trechos não interpretados. */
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

  /** Os registros dos produtos com estes SKUs, como `fetchRecords` os entrega. */
  protected abstract fetchProducts(skus: string[]): Promise<unknown[]>;

  /** Os filtros da URL que a fonte não sabe aplicar; por padrão, nenhum. */
  protected ignoredFilters(_url: URL): IgnoredFilter[] {
    return [];
  }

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
    const groups = this.groupByCode(this.uniqueBySku(valid));
    const known = await this.deps.publications.findByCodes(this.source, [
      ...groups.keys(),
    ]);
    const byCode = new Map(known.map((pub) => [pub.source.code, pub]));

    const existing: PublicationRef[] = [];
    const toCreate: NewPublicationDraft[] = [];
    const toAddVariant: ImportPlan["toAddVariant"] = [];
    const takeOvers: (NewPublicationDraft & { publicationId: ObjectId })[] = [];
    for (const [code, group] of groups) {
      const publication = byCode.get(code);
      if (!publication) {
        toCreate.push(this.draftOf(group));
        continue;
      }
      for (const record of group) {
        if (this.takesOver(record, publication)) {
          takeOvers.push({
            record,
            variants: [],
            others: [],
            publicationId: publication._id,
          });
        } else if (this.isNewVariant(record, publication)) {
          toAddVariant.push({
            ...this.variantOf(record),
            publicationId: publication._id,
          });
        } else {
          existing.push(this.refOf(record));
        }
      }
    }

    return {
      source: this.source,
      url: url.href,
      found: raw.length,
      ignoredFilters: this.ignoredFilters(url),
      existing,
      toImport: await this.interpret(toCreate),
      toAddVariant,
      toTakeOver: await this.interpret(takeOvers),
      failures,
    };
  }

  /** Grava o que o plano decidiu importar. Só fala com o banco. */
  async execute(plan: ImportPlan): Promise<ImportReport> {
    const report: ImportReport = {
      created: [],
      existing: [...plan.existing],
      variantsAdded: [],
      takenOver: [],
      pending: [],
      preSale: [],
      missingFields: [],
      failures: [...plan.failures],
    };

    const saved: SavedCatalog = { series: new Map(), issues: new Map() };
    const lateVariants: PlannedPublication[] = [];
    for (const planned of plan.toImport) {
      const { record, others } = planned;
      const variants = planned.variants.map((variant) => this.refOf(variant));
      try {
        // Series e Issues antes da Publication: ela nunca aponta para uma Issue que não existe
        const contents = await this.saveContents(planned.contents, saved);
        const publication = await this.deps.publications.create(
          this.toPublication(planned, contents),
        );
        report.created.push(this.publicationRef(publication));
        this.addDetailsToReport(report, publication);
        report.variantsAdded.push(...variants);
        report.existing.push(...others);
      } catch (error) {
        if (this.isDuplicatePublication(error)) {
          // outra importação gravou esta Publication depois do plano: as
          // variantes vão para ela, como numa Publication que já existia
          report.existing.push(this.refOf(record), ...others);
          lateVariants.push(planned);
          continue;
        }
        log.error(`falha ao gravar ${this.source} ${record.sku}`, error);
        // sem a Publication, as variantes e os outros produtos dela também não entraram
        const code = error instanceof AppError ? error.code : "internal_error";
        report.failures.push(
          {
            ...this.refOf(record),
            code,
            ...(error instanceof ValidationError && { fields: error.fields }),
          },
          ...[...variants, ...others].map((ref) => ({ ...ref, code })),
        );
      }
    }

    // antes das variantes: a capa que era a principal passa a ser uma delas
    for (const planned of plan.toTakeOver) {
      await this.takeOver(planned, saved, report);
    }

    const toAddVariant = [
      ...plan.toAddVariant,
      ...(await this.variantsOfLatePublications(lateVariants, report)),
    ];
    for (const { publicationId, ...variant } of toAddVariant) {
      const ref = this.refOf(variant);
      try {
        const added = await this.deps.publications.addVariant(publicationId, {
          sku: variant.sku,
          coverUrl: variant.coverUrl,
        });
        // sem acrescentar, outra importação já a gravou (ou a Publication foi apagada)
        if (added) report.variantsAdded.push(ref);
        else report.existing.push(ref);
      } catch (error) {
        log.error(
          `falha ao gravar a variante ${this.source} ${ref.sku}`,
          error,
        );
        report.failures.push({
          ...ref,
          code: error instanceof AppError ? error.code : "internal_error",
          ...(error instanceof ValidationError && { fields: error.fields }),
        });
      }
    }

    return report;
  }

  /**
   * Backfill (ver GLOSSARY.md): busca de novo na fonte o produto da
   * Publication e as Variants sem capa, e completa só o que falta. Um campo
   * que já tem valor nunca é sobrescrito; um que a fonte também não
   * entrega continua em `missingFields`.
   */
  async backfill(publication: Publication): Promise<BackfillResult> {
    const coverless = publication.variants
      .filter((variant) => variant.coverUrl === null)
      .map((variant) => variant.sku);
    const skus = [...coverless];
    if (publication.missingFields.length > 0) {
      skus.unshift(publication.source.sku);
    }

    let filled: string[] = [];
    let missingFields = publication.missingFields;
    let variantCovers = 0;
    if (skus.length > 0) {
      const records = this.validRecords(await this.fetchProducts(skus));
      const bySku = new Map(records.map((record) => [record.sku, record]));
      ({ filled, missingFields } = await this.fillMissing(
        publication,
        bySku.get(publication.source.sku),
      ));
      for (const sku of coverless) {
        const coverUrl = bySku.get(sku)?.coverUrl;
        if (!coverUrl) continue;
        const set = await this.deps.publications.setVariantCover(
          publication._id,
          sku,
          coverUrl,
        );
        if (set) variantCovers++;
      }
    }
    return BackfillResultSchema.parse({ filled, variantCovers, missingFields });
  }

  /**
   * Grava na Publication os campos de `missingFields` que o registro traz,
   * e devolve quais foram e o que continua faltando. O que completar é
   * decidido no documento relido na hora da escrita: um campo que outra
   * escrita preencheu nesse meio-tempo não é sobrescrito. O "Conteúdo
   * original" passa pelo mesmo caminho da importação: as Series e as Issues
   * são gravadas, e o pendente é recalculado.
   */
  private async fillMissing(
    publication: Publication,
    record: ImportRecord | undefined,
  ): Promise<Pick<BackfillResult, "filled" | "missingFields">> {
    const unchanged = { filled: [], missingFields: publication.missingFields };
    if (!record) return unchanged;
    const [planned] = await this.interpret([
      { record, variants: [], others: [] },
    ]);
    if (!planned) return unchanged;
    const next = this.toPublication(planned, []);

    // o que o registro traz para cada campo que falta
    const found = new Map<string, Partial<NewPublication>>();
    for (const field of publication.missingFields) {
      if (record.missingFields.includes(field)) continue;
      if (field === ORIGINAL_CONTENT_FIELD) {
        if (!planned.originalContent.text) continue;
        found.set(field, {
          contents: await this.saveContents(planned.contents, {
            series: new Map(),
            issues: new Map(),
          }),
          originalContent: planned.originalContent,
          pending: planned.pending,
        });
      } else if (this.isBackfillField(field) && this.hasValue(next[field])) {
        found.set(field, { [field]: next[field] });
      }
    }
    if (found.size === 0) return unchanged;

    let filled: string[] = [];
    const saved = await this.deps.publications.update(
      publication._id,
      (current) => {
        filled = current.missingFields.filter((field) => found.has(field));
        return Object.assign(
          {
            missingFields: current.missingFields.filter(
              (field) => !found.has(field),
            ),
          },
          ...filled.map((field) => found.get(field)),
        );
      },
    );
    return { filled, missingFields: saved.missingFields };
  }

  private isBackfillField(field: string): field is BackfillField {
    return (BACKFILL_FIELDS as readonly string[]).includes(field);
  }

  /** Os registros válidos; um inválido fica de fora, como numa falha da importação. */
  private validRecords(raw: unknown[]): ImportRecord[] {
    return raw.flatMap((item) => {
      try {
        return [validate(ImportRecordSchema, item)];
      } catch (error) {
        if (!(error instanceof ValidationError)) throw error;
        log.warn(`registro inválido de ${this.source}`, error.fields);
        return [];
      }
    });
  }

  /**
   * A capa principal assume a Publication que só tinha a variante: os dados
   * dela substituem os da Publication, a capa antiga vai para `variants` e
   * o preço entra no histórico. Se outra importação já fez isso depois do
   * plano, a capa principal conta como já existente.
   */
  private async takeOver(
    { publicationId, ...planned }: ImportPlan["toTakeOver"][number],
    saved: SavedCatalog,
    report: ImportReport,
  ) {
    const ref = this.refOf(planned.record);
    try {
      const current = await this.deps.publications.findById(publicationId);
      if (current?.source.kind !== "variant") {
        report.existing.push(ref);
        return;
      }
      const contents = await this.saveContents(planned.contents, saved);
      const {
        variants: _,
        prices,
        ...data
      } = this.keepWhatIsMissing(
        this.toPublication(planned, contents),
        current,
      );
      const publication = await this.deps.publications.replaceSource(
        publicationId,
        current.source.sku,
        data,
        prices,
      );
      if (!publication) {
        // outra importação assumiu a Publication entre a leitura e a escrita
        report.existing.push(ref);
        return;
      }
      report.takenOver.push(ref);
      this.addDetailsToReport(report, publication);
    } catch (error) {
      log.error(`falha ao gravar ${this.source} ${ref.sku}`, error);
      report.failures.push({
        ...ref,
        code: error instanceof AppError ? error.code : "internal_error",
        ...(error instanceof ValidationError && { fields: error.fields }),
      });
    }
  }

  /**
   * Na assunção, o que a fonte não entregou da capa principal fica como a
   * Publication já tinha: o conteúdo é o mesmo da variante. ISBN e capa são
   * de cada produto e não passam de um para o outro (a capa antiga vai para
   * `variants`).
   */
  private keepWhatIsMissing(
    next: NewPublication,
    current: Publication,
  ): NewPublication {
    const kept = { ...next };
    const stillMissing: string[] = [];
    for (const field of next.missingFields) {
      if (field === "originalContent" && current.originalContent.text) {
        kept.contents = current.contents;
        kept.originalContent = current.originalContent;
        kept.pending = current.pending;
      } else if (this.isKeptField(field) && this.hasValue(current[field])) {
        Object.assign(kept, { [field]: current[field] });
      } else {
        stillMissing.push(field);
      }
    }
    kept.missingFields = stillMissing;
    return kept;
  }

  private isKeptField(field: string): field is KeptField {
    return (KEPT_FIELDS as readonly string[]).includes(field);
  }

  private hasValue(value: unknown): boolean {
    if (Array.isArray(value)) return value.length > 0;
    return value !== null && value !== undefined;
  }

  /**
   * As variantes das Publications que outra importação criou entre o plano
   * e a gravação, apontadas para a Publication gravada. Se não der para
   * achá-la, as variantes vão para as falhas.
   */
  private async variantsOfLatePublications(
    late: PlannedPublication[],
    report: ImportReport,
  ): Promise<ImportPlan["toAddVariant"]> {
    const withVariants = late.filter(({ variants }) => variants.length > 0);
    if (withVariants.length === 0) return [];
    const codes = withVariants.map(({ record }) => record.code);
    try {
      const found = await this.deps.publications.findByCodes(
        this.source,
        codes,
      );
      const byCode = new Map(found.map((pub) => [pub.source.code, pub._id]));
      return withVariants.flatMap(({ record, variants }) => {
        const publicationId = byCode.get(record.code);
        if (!publicationId) return [];
        return variants.map((variant) => ({ ...variant, publicationId }));
      });
    } catch (error) {
      log.error(`falha ao buscar ${this.source} ${codes.join(", ")}`, error);
      const code = error instanceof AppError ? error.code : "internal_error";
      for (const { variants } of withVariants) {
        report.failures.push(
          ...variants.map((variant) => ({ ...this.refOf(variant), code })),
        );
      }
      return [];
    }
  }

  /**
   * Só monta o documento: quem o valida contra o `PublicationSchema` é o
   * `publications.create`, antes de gravar. Um documento inválido vira
   * falha no relatório, em `execute`.
   */
  private toPublication(
    { record, variants, originalContent, pending }: PlannedPublication,
    contents: IssueRef[],
  ): NewPublication {
    const now = this.now();
    return {
      source: {
        name: this.source,
        code: record.code,
        sku: record.sku,
        kind: record.kind,
        url: record.url,
      },
      publisherCollection: record.publisherCollection
        ? {
            ...record.publisherCollection,
            number: record.publisherCollection.number ?? null,
          }
        : null,
      isbn: record.isbn ?? null,
      title: record.title,
      pages: record.pages ?? null,
      binding: record.binding ?? null,
      releaseDate: record.releaseDate ?? null,
      authors: record.authors,
      editorial: record.editorial ?? null,
      isPreSale: record.isPreSale,
      coverUrl: record.coverUrl ?? null,
      variants: variants.map(({ sku, coverUrl }) => ({ sku, coverUrl })),
      prices: record.price ? [{ ...record.price, seenAt: now }] : [],
      contents,
      originalContent,
      pending,
      missingFields: record.missingFields,
    };
  }

  /**
   * Interpreta o "Conteúdo original" de cada registro e resolve as Series
   * citadas pela chave ou por uma Series Alias. Só lê o banco.
   */
  private async interpret<T extends NewPublicationDraft>(
    drafts: T[],
  ): Promise<(T & PlannedPublication)[]> {
    const parsed = drafts.map((draft) => ({
      draft,
      ...OriginalContentParser.parse(draft.record.originalContentHtml),
    }));
    const keys = parsed.flatMap(({ candidates }) =>
      candidates.map((c) =>
        OriginalContentParser.seriesKey(c.title, c.startYear),
      ),
    );
    const known = await this.knownSeries([...new Set(keys)]);

    return parsed.map(({ draft, text, candidates, unparsed }) => {
      const resolved = this.resolveCandidates(candidates, known);
      const allUnparsed = [...unparsed, ...resolved.unparsed];
      return {
        ...draft,
        originalContent: { text, unparsed: allUnparsed },
        contents: resolved.contents,
        pending: allUnparsed.length > 0 || resolved.contents.length === 0,
      };
    });
  }

  /**
   * As Series do Catalog para cada chave, achadas pela chave delas ou por
   * uma Series Alias. A chave da própria Series vence a alias de outra.
   */
  private async knownSeries(keys: string[]): Promise<Map<string, Series>> {
    const found = await this.deps.series.findByKeysOrAliases(keys);
    const known = new Map<string, Series>();
    for (const series of found) {
      for (const alias of series.aliases) known.set(alias, series);
    }
    for (const series of found) known.set(series.key, series);
    return known;
  }

  /**
   * As Issues candidatas com a Series resolvida, na ordem do texto e sem
   * repetição. Uma Series desconhecida com nome que parece português não é
   * criada: o trecho dela volta como não interpretado.
   */
  private resolveCandidates(
    candidates: IssueCandidate[],
    known: Map<string, Series>,
  ): { contents: PlannedIssue[]; unparsed: string[] } {
    const issues = new Map<string, PlannedIssue>();
    const unparsed = new Set<string>();
    for (const { title, startYear, number, piece } of candidates) {
      const key = OriginalContentParser.seriesKey(title, startYear);
      const existing = known.get(key);
      if (!existing && OriginalContentParser.looksPortuguese(title)) {
        // criar daria uma Series falsa com o nome traduzido
        unparsed.add(piece);
        continue;
      }
      const series: PlannedSeries = existing
        ? {
            id: existing._id,
            key: existing.key,
            title: existing.title,
            startYear: existing.startYear,
          }
        : { key, title, startYear };
      const issueKey = this.issueKey(series.key, number);
      if (!issues.has(issueKey)) issues.set(issueKey, { series, number });
    }
    return { contents: [...issues.values()], unparsed: [...unparsed] };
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
   * Se o erro é a trava do índice único de código-base das Publications.
   * Outra chave duplicada (de uma Series ou Issue) é falha, não "já existe".
   */
  private isDuplicatePublication(error: unknown): boolean {
    return (
      error instanceof MongoServerError &&
      error.code === DUPLICATE_KEY &&
      error.keyPattern?.["source.code"] !== undefined
    );
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }

  /** O que a Publication gravada agora tem a avisar: pendente, pré-venda, dados faltando. */
  private addDetailsToReport(report: ImportReport, publication: Publication) {
    const ref = this.publicationRef(publication);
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

  /** Os registros de cada código-base, na ordem em que o código apareceu. */
  private groupByCode(records: ImportRecord[]): Map<string, ImportRecord[]> {
    const groups = new Map<string, ImportRecord[]>();
    for (const record of records) {
      const group = groups.get(record.code);
      if (group) group.push(record);
      else groups.set(record.code, [record]);
    }
    return groups;
  }

  /**
   * A Publication nova de um grupo: o registro preferido (ver
   * `KIND_PREFERENCE`), as variantes que sobram e as outras reimpressões.
   */
  private draftOf(group: ImportRecord[]): NewPublicationDraft {
    const record = this.preferred(group);
    const rest = group.filter((other) => other !== record);
    return {
      record,
      variants: rest
        .filter((other) => other.kind === "variant")
        .map((variant) => this.variantOf(variant)),
      others: rest
        .filter((other) => other.kind !== "variant")
        .map((other) => this.refOf(other)),
    };
  }

  /**
   * Se o registro é uma variante que a Publication ainda não tem. Uma
   * Publication apagada não recebe variantes.
   */
  /**
   * Se o registro é a capa principal de uma Publication cujos dados vêm de
   * uma variante. A capa principal é a referência: os dados dela vencem.
   */
  private takesOver(record: ImportRecord, publication: Publication) {
    return (
      record.kind === "regular" &&
      publication.source.kind === "variant" &&
      !publication.deletedAt
    );
  }

  private isNewVariant(record: ImportRecord, publication: Publication) {
    if (record.kind !== "variant" || publication.deletedAt) return false;
    if (record.sku === publication.source.sku) return false;
    return !publication.variants.some(({ sku }) => sku === record.sku);
  }

  private variantOf(record: ImportRecord): PlannedVariant {
    return { ...this.refOf(record), coverUrl: record.coverUrl ?? null };
  }

  /** O registro de que sai a Publication (ver `KIND_PREFERENCE`); no empate, o primeiro. */
  private preferred(group: ImportRecord[]): ImportRecord {
    const rank = (record: ImportRecord) => KIND_PREFERENCE.indexOf(record.kind);
    return group.reduce((best, record) =>
      rank(record) < rank(best) ? record : best,
    );
  }

  /** O que dá para aproveitar de um registro inválido para identificá-lo. */
  private identify(item: unknown): Pick<ImportFailure, "sku" | "title"> {
    const { sku, title } = (item ?? {}) as Record<string, unknown>;
    return {
      sku: typeof sku === "string" && sku ? sku : undefined,
      title: typeof title === "string" && title ? title : undefined,
    };
  }

  private refOf(record: PublicationRef): PublicationRef {
    return { sku: record.sku, title: record.title };
  }

  private publicationRef(publication: Publication): PublicationRef {
    return { sku: publication.source.sku, title: publication.title };
  }
}
