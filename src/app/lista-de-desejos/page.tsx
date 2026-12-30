import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { PublicationGridSkeleton } from "@/components/catalog/publication-grid-skeleton";
import { PublicationResults } from "@/components/catalog/publication-results";
import { PageMain } from "@/components/page-main";

/** Lista de desejos: o que quem usa quer, um cartão por desejo, com a busca e os filtros de "Publicações". */
export default function MyWishlistPage({
  searchParams,
}: PageProps<"/lista-de-desejos">) {
  const t = useTranslations("MyWishlist");
  return (
    <PageMain className="gap-6">
      <h1 className="text-2xl font-bold sm:text-[28px]">{t("title")}</h1>
      <Suspense fallback={<PublicationGridSkeleton />}>
        <PublicationResults searchParams={searchParams} scope="wishlist" />
      </Suspense>
    </PageMain>
  );
}
