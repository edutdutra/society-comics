import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PublicationCard } from "@/components/catalog/publication-card";
import { PUBLICATION_GRID } from "@/components/catalog/publication-grid";
import { Session } from "@/lib/session";
import { UrlUtils } from "@/lib/url-utils";
import { getServices } from "@/server/services";

type CollectionNeighborsProps = {
  publicationId: string;
  collection: { code: string; name: string };
};

/**
 * Outras Publications da Publisher Collection (a primeira, a anterior, a
 * seguinte e a última), em cartões, com o link para a coleção inteira na
 * lista. Sem nenhuma, a seção não aparece. Lê o banco: fica dentro de
 * `<Suspense>`.
 */
export async function CollectionNeighbors({
  publicationId,
  collection,
}: CollectionNeighborsProps) {
  const [{ catalog }, userId] = await Promise.all([
    getServices(),
    Session.currentUserId(),
  ]);
  const neighbors = await catalog.collectionNeighbors(publicationId, userId);
  if (neighbors.length === 0) return null;
  const t = await getTranslations("Publication.neighbors");

  return (
    <section
      aria-labelledby="collection-neighbors"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="collection-neighbors" className="text-lg font-semibold">
          {t("title", { collection: collection.name })}
        </h2>
        <Link
          href={UrlUtils.href("/", {
            colecao: collection.code,
            ordem: "numero",
          })}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:underline"
        >
          {t("seeAll")}
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <ul aria-label={t("listLabel")} className={PUBLICATION_GRID}>
        {neighbors.map((publication) => (
          <li key={publication.id}>
            <PublicationCard
              publication={publication}
              signedIn={userId !== null}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
