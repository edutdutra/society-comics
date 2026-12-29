import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { PublicationGridSkeleton } from "@/components/catalog/publication-grid-skeleton";
import { PublicationResults } from "@/components/catalog/publication-results";
import { PageMain } from "@/components/page-main";

/** Minha coleção: as capas que quem usa tem, um cartão por capa, com a busca e os filtros de "Publicações". */
export default function MyCollectionPage({
  searchParams,
}: PageProps<"/minha-colecao">) {
  const t = useTranslations("MyCollection");
  return (
    <PageMain className="gap-6">
      <h1 className="text-2xl font-bold sm:text-[28px]">{t("title")}</h1>
      <Suspense fallback={<PublicationGridSkeleton />}>
        <PublicationResults searchParams={searchParams} scope="collection" />
      </Suspense>
    </PageMain>
  );
}
