import { ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { BadRequestError, NotFoundError } from "@/server/errors";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { BackfillResult } from "@/server/schemas/importer/backfill";
import type { ImporterService } from "@/server/services/importer/importer-service";

export type BackfillDeps = {
  publications: PublicationRepository;
  /** Os importadores, um por fonte: o da fonte da Publication faz o Backfill. */
  importers: ImporterService[];
};

/**
 * Backfill (ver GLOSSARY.md): completa pela fonte os campos que faltam
 * numa Publication, sem sobrescrever nada. Acha a Publication e passa para
 * o importador da fonte dela, que sabe buscar o produto de novo.
 */
export class BackfillService {
  constructor(private readonly deps: BackfillDeps) {}

  async backfill(publicationId: string): Promise<BackfillResult> {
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
    const importer = this.deps.importers.find(
      (candidate) => candidate.source === publication.source.name,
    );
    if (!importer) {
      throw new BadRequestError(
        "backfill_source_unsupported",
        `No importer for source ${publication.source.name}`,
        { context: { publicationId, source: publication.source.name } },
      );
    }
    return importer.backfill(publication);
  }
}
