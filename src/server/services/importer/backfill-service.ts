import { ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { BadRequestError, NotFoundError } from "@/server/errors";
import type {
  NewPublication,
  PublicationRepository,
} from "@/server/repositories/publication-repository";
import {
  BACKFILLED_FIELDS,
  type BackfilledField,
  type BackfillResult,
  BackfillResultSchema,
} from "@/server/schemas/importer/backfill";
import type { Publication } from "@/server/schemas/models/publication";
import type {
  ImporterService,
  LookedUpProduct,
} from "@/server/services/importer/importer-service";

/** O que o produto traz para cada campo que falta. */
type FoundFields = Map<BackfilledField, Partial<NewPublication>>;

type FillOutcome = Pick<BackfillResult, "filled" | "missingFields">;

export type BackfillDeps = {
  publications: PublicationRepository;
  /** Os importadores, um por fonte: o da fonte da Publication busca o produto. */
  importers: ImporterService[];
};

/**
 * Backfill (ver GLOSSARY.md): busca de novo na fonte o produto da
 * Publication e as Variants sem capa, e completa só o que falta. Um campo
 * que já tem valor nunca é sobrescrito; um que a fonte também não entrega
 * continua em `missingFields`. O importador da fonte só busca e interpreta
 * o produto; o que completar é decidido aqui.
 */
export class BackfillService {
  constructor(private readonly deps: BackfillDeps) {}

  async backfill(publicationId: string): Promise<BackfillResult> {
    const publication = await this.find(publicationId);
    const importer = this.importerOf(publication);
    const coverless = publication.variants
      .filter((variant) => variant.coverUrl === null)
      .map((variant) => variant.sku);
    const skus = [...coverless];
    if (publication.missingFields.length > 0) {
      skus.unshift(publication.source.sku);
    }
    if (skus.length === 0) {
      return BackfillResultSchema.parse({
        filled: [],
        variantCovers: 0,
        missingFields: publication.missingFields,
      });
    }

    const products = await importer.lookup(skus);
    const bySku = new Map(
      products.map((product) => [product.publication.source.sku, product]),
    );
    const { filled, missingFields } = await this.fillMissing(
      publication,
      importer,
      bySku.get(publication.source.sku),
    );
    const variantCovers = await this.fillVariantCovers(
      publication,
      coverless,
      bySku,
    );
    return BackfillResultSchema.parse({ filled, variantCovers, missingFields });
  }

  private async find(publicationId: string): Promise<Publication> {
    let publication = null;
    if (RegexUtils.OBJECT_ID_HEX.test(publicationId)) {
      publication = await this.deps.publications.findById(
        new ObjectId(publicationId),
      );
    }
    if (!publication) {
      throw new NotFoundError(
        "publication_not_found",
        `Publication ${publicationId} not found`,
        { context: { publicationId } },
      );
    }
    return publication;
  }

  private importerOf(publication: Publication): ImporterService {
    const importer = this.deps.importers.find(
      (candidate) => candidate.source === publication.source.name,
    );
    if (!importer) {
      throw new BadRequestError(
        "backfill_source_unsupported",
        `No importer for source ${publication.source.name}`,
        {
          context: {
            publicationId: publication._id,
            source: publication.source.name,
          },
        },
      );
    }
    return importer;
  }

  /**
   * Grava na Publication os campos de `missingFields` que o produto traz, e
   * devolve quais foram e o que continua faltando. O que completar é
   * decidido no documento relido na hora da escrita: um campo que outra
   * escrita preencheu nesse meio-tempo não é sobrescrito. O "Conteúdo
   * original" grava as Series e as Issues como a importação, e o pendente
   * vem junto.
   */
  private async fillMissing(
    publication: Publication,
    importer: ImporterService,
    product: LookedUpProduct | undefined,
  ): Promise<FillOutcome> {
    const unchanged = { filled: [], missingFields: publication.missingFields };
    if (!product) return unchanged;
    const found = await this.foundFields(publication, importer, product);
    if (found.size === 0) return unchanged;

    let filled: BackfilledField[] = [];
    const saved = await this.deps.publications.update(
      publication._id,
      (current) => {
        filled = [...found.keys()].filter((field) =>
          current.missingFields.includes(field),
        );
        return Object.assign(
          {
            missingFields: current.missingFields.filter(
              (field) => !this.isBackfilledField(field) || !found.has(field),
            ),
          },
          ...filled.map((field) => found.get(field)),
        );
      },
    );
    return { filled, missingFields: saved.missingFields };
  }

  /** O que o produto traz para cada campo que falta na Publication. */
  private async foundFields(
    publication: Publication,
    importer: ImporterService,
    { publication: next, contents }: LookedUpProduct,
  ): Promise<FoundFields> {
    const found: FoundFields = new Map();
    for (const field of publication.missingFields) {
      if (!this.isBackfilledField(field)) continue;
      if (next.missingFields.includes(field)) continue;
      if (field === "originalContent") {
        if (!next.originalContent.text) continue;
        found.set(field, {
          contents: await importer.saveContents(contents),
          originalContent: next.originalContent,
          pending: next.pending,
        });
      } else if (this.hasValue(next[field])) {
        found.set(field, { [field]: next[field] });
      }
    }
    return found;
  }

  /** Grava a capa de cada Variant que ainda não tem uma; devolve quantas. */
  private async fillVariantCovers(
    publication: Publication,
    coverless: string[],
    bySku: Map<string, LookedUpProduct>,
  ): Promise<number> {
    let count = 0;
    for (const sku of coverless) {
      const coverUrl = bySku.get(sku)?.publication.coverUrl;
      if (!coverUrl) continue;
      const set = await this.deps.publications.setVariantCover(
        publication._id,
        sku,
        coverUrl,
      );
      if (set) count++;
    }
    return count;
  }

  private isBackfilledField(field: string): field is BackfilledField {
    return (BACKFILLED_FIELDS as readonly string[]).includes(field);
  }

  private hasValue(value: unknown): boolean {
    if (Array.isArray(value)) return value.length > 0;
    return value !== null && value !== undefined;
  }
}
