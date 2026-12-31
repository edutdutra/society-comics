import { io } from "next/cache";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackfillButton } from "@/components/catalog/backfill-button";
import { CollectionNeighbors } from "@/components/catalog/collection-neighbors";
import { OwnButton } from "@/components/catalog/own-button";
import { PendingNotice } from "@/components/catalog/pending-notice";
import { PublicationBadges } from "@/components/catalog/publication-badges";
import { PublicationCover } from "@/components/catalog/publication-cover";
import { PublicationFacts } from "@/components/catalog/publication-facts";
import { PublicationIssues } from "@/components/catalog/publication-issues";
import { PublicationVariants } from "@/components/catalog/publication-variants";
import { WantButton } from "@/components/catalog/want-button";
import { Session } from "@/lib/session";
import { getServices } from "@/server/services";

type PublicationDetailsProps = {
  params: Promise<{ id: string }>;
};

/**
 * A página de uma Publication: a capa, para o User o "Quero" (qualquer
 * capa) e o "Tenho" (a capa principal), os dados (com o Backfill, só para
 * o Admin, quando falta algum), o aviso de pendente, as
 * edições originais, as capas variantes e, abaixo, outras da mesma
 * Publisher Collection. Lê o banco a cada visita: fica dentro de
 * `<Suspense>` na página. A sinopse não aparece, pelos termos da fonte.
 */
export async function PublicationDetails({ params }: PublicationDetailsProps) {
  const { id } = await params;
  // o driver do Mongo lê o relógio, que só pode rodar durante a requisição
  await io();
  const [{ catalog }, user, userId] = await Promise.all([
    getServices(),
    Session.currentUser(),
    Session.currentUserId(),
  ]);
  const publication = await catalog.getPublication(id, userId);
  if (!publication) notFound();
  const t = await getTranslations("Publication");

  return (
    <div className="flex flex-col gap-12">
      <article className="grid gap-8 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-10">
        <div className="mx-auto w-full max-w-[280px] sm:max-w-[320px] lg:mx-0 lg:max-w-none">
          <PublicationCover
            src={publication.coverUrl}
            title={publication.title}
            alt={t("coverAlt", { title: publication.title })}
            fallbackLabel={t("noCover")}
          />
        </div>
        <div className="flex flex-col gap-8">
          <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-3">
              <PublicationBadges
                isPreSale={publication.isPreSale}
                pending={publication.pending}
                className="flex-wrap"
              />
              <h1 className="text-2xl font-bold sm:text-[28px]">
                {publication.title}
              </h1>
            </div>
            {user && (
              <div className="flex flex-wrap justify-end gap-2">
                <WantButton
                  publicationId={publication.id}
                  wanted={publication.wantsAnyCover}
                  labeled
                />
                <OwnButton
                  publicationId={publication.id}
                  owned={publication.ownedCovers.includes(
                    publication.mainCoverSku,
                  )}
                  onOrder={publication.onOrderCovers.includes(
                    publication.mainCoverSku,
                  )}
                  preSale={publication.isPreSale}
                  coverSku={publication.mainCoverSku}
                  labeled
                />
                {user.role === "admin" && publication.backfillable && (
                  <BackfillButton publicationId={publication.id} />
                )}
              </div>
            )}
          </div>
          <PublicationFacts publication={publication} />
          {publication.pending && (
            <PendingNotice unparsed={publication.unparsed} />
          )}
          <PublicationIssues issues={publication.contents} />
          <PublicationVariants
            publicationId={publication.id}
            title={publication.title}
            variants={publication.variants}
            ownedCovers={publication.ownedCovers}
            onOrderCovers={publication.onOrderCovers}
            preSale={publication.isPreSale}
            wantedCovers={publication.wantedCovers}
            signedIn={user !== null}
          />
        </div>
      </article>
      {publication.publisherCollection && (
        <Suspense fallback={null}>
          <CollectionNeighbors
            publicationId={publication.id}
            collection={publication.publisherCollection}
          />
        </Suspense>
      )}
    </div>
  );
}
