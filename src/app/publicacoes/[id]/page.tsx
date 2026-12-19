import { Suspense } from "react";
import { PublicationDetails } from "@/components/catalog/publication-details";
import { PublicationDetailsSkeleton } from "@/components/catalog/publication-details-skeleton";
import { PageMain } from "@/components/page-main";

/** Publicação: os dados, as capas e as edições originais de uma Publication. */
export default function PublicationPage({
  params,
}: PageProps<"/publicacoes/[id]">) {
  return (
    <PageMain>
      <Suspense fallback={<PublicationDetailsSkeleton />}>
        <PublicationDetails params={params} />
      </Suspense>
    </PageMain>
  );
}
