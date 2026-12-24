import { io } from "next/cache";
import { notFound } from "next/navigation";
import { PendingNotice } from "@/components/catalog/pending-notice";
import { PublicationBadges } from "@/components/catalog/publication-badges";
import { PublicationFacts } from "@/components/catalog/publication-facts";
import { PublicationGallery } from "@/components/catalog/publication-gallery";
import { PublicationIssues } from "@/components/catalog/publication-issues";
import { getServices } from "@/server/services";

type PublicationDetailsProps = {
  params: Promise<{ id: string }>;
};

/**
 * A página de uma Publication: capas, dados, aviso de pendente e edições
 * originais. Lê o banco a cada visita: fica dentro de
 * `<Suspense>` na página. A sinopse não aparece, pelos termos da fonte.
 */
export async function PublicationDetails({ params }: PublicationDetailsProps) {
  const { id } = await params;
  // o driver do Mongo lê o relógio, que só pode rodar durante a requisição
  await io();
  const { catalog } = await getServices();
  const publication = await catalog.getPublication(id);
  if (!publication) notFound();

  const covers = [
    publication.coverUrl,
    ...publication.variants.map((variant) => variant.coverUrl),
  ];

  return (
    <article className="grid gap-8 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-10">
      <PublicationGallery title={publication.title} covers={covers} />
      <div className="flex flex-col gap-8">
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
        <PublicationFacts publication={publication} />
        {publication.pending && (
          <PendingNotice unparsed={publication.unparsed} />
        )}
        <PublicationIssues issues={publication.contents} />
      </div>
    </article>
  );
}
