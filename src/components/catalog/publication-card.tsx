import Link from "next/link";
import { useTranslations } from "next-intl";
import { OnOrderButton } from "@/components/catalog/on-order-button";
import { OwnButton } from "@/components/catalog/own-button";
import { PublicationBadges } from "@/components/catalog/publication-badges";
import { PublicationCover } from "@/components/catalog/publication-cover";
import { WantButton } from "@/components/catalog/want-button";
import { Badge } from "@/components/ui/badge";
import type { CatalogScope } from "@/server/schemas/catalog/catalog-query";
import type { PublicationSummary } from "@/server/schemas/catalog/publication-summary";

type PublicationCardProps = {
  publication: PublicationSummary;
  /** A lista do cartão; fora de uma lista ("Mais da coleção"), o Catalog. */
  scope?: CatalogScope;
  /** Se quem vê é um User: só ele vê "Quero" e "Tenho". */
  signedIn: boolean;
};

/**
 * Um item da grade: a capa com os selos (o número na Publisher Collection
 * no canto oposto) e, para o User, os botões "Quero" e "Tenho" (numa capa
 * a caminho de "Minha coleção", "Chegou" e "Tenho"), o título, sempre com
 * a altura de duas linhas, e, quando a busca casou por uma Issue, a linha
 * "Contém".
 *
 * O link é o título, esticado sobre o cartão inteiro (`after:inset-0`): o
 * cartão todo leva à Publication, e os botões, que ficam por cima, não estão
 * dentro do link (um botão dentro de um link é HTML inválido).
 */
export function PublicationCard({
  publication,
  scope = "catalog",
  signedIn,
}: PublicationCardProps) {
  const t = useTranslations("Catalog");
  const number = publication.publisherCollection?.number;
  // o que os botões fazem depende da lista (spec 0003, "Cartão"): no
  // Catalog, valem para a Publication; em "Minha coleção", o "Tenho" vale
  // para a capa do item; na Lista de desejos, os dois valem para a capa
  // desejada, e o "Tenho" é o "comprei": a capa desejada nunca é uma que
  // se tem, então ele começa desligado
  let ownCoverSku: string | null = null;
  let ownPressed = publication.owned;
  let ownOnOrder = publication.onOrder;
  let wantCoverSku: string | null = null;
  if (scope === "collection") ownCoverSku = publication.coverSku;
  if (scope === "wishlist") {
    ownCoverSku = publication.coverSku;
    ownPressed = false;
    ownOnOrder = false;
    wantCoverSku = publication.coverSku;
  }
  // a capa a caminho de "Minha coleção" tem o "Chegou" no lugar do "Quero",
  // que numa capa que se tem só daria erro
  let arrivingCoverSku: string | null = null;
  if (scope === "collection" && publication.onOrder) {
    arrivingCoverSku = publication.coverSku;
  }

  return (
    <article className="group relative flex h-full flex-col gap-2.5 rounded-xl bg-card p-2.5 shadow-card transition-shadow hover:shadow-md has-[a:focus-visible]:shadow-md has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring">
      <div className="relative">
        <PublicationCover
          src={publication.coverUrl}
          title={publication.title}
          fallbackLabel={t("noCover")}
          withActions={signedIn}
        />
        <PublicationBadges
          isPreSale={publication.isPreSale}
          pending={publication.pending}
          coverCount={publication.coverCount}
          onOrder={scope === "collection" && publication.onOrder}
          className="absolute top-2 left-2 flex-col items-start"
        />
        {number && (
          <Badge variant="neutral" className="absolute top-2 right-2">
            {t("number", { number })}
          </Badge>
        )}
        {signedIn && (
          <div className="absolute right-2 bottom-2 z-10 flex gap-2">
            {arrivingCoverSku === null && (
              <WantButton
                publicationId={publication.id}
                wanted={publication.wanted}
                coverSku={wantCoverSku}
              />
            )}
            {arrivingCoverSku !== null && (
              <OnOrderButton
                publicationId={publication.id}
                coverSku={arrivingCoverSku}
                onOrder
              />
            )}
            <OwnButton
              publicationId={publication.id}
              owned={ownPressed}
              onOrder={ownOnOrder}
              preSale={publication.isPreSale}
              coverSku={ownCoverSku}
            />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-0.5 px-0.5">
        {/* duas linhas sempre: os cartões de uma fileira ficam do mesmo tamanho */}
        <Link
          href={`/publicacoes/${publication.id}`}
          className="line-clamp-2 min-h-[2lh] text-sm font-semibold outline-none group-hover:text-primary after:absolute after:inset-0 after:rounded-xl focus-visible:text-primary"
        >
          {publication.title}
        </Link>
        {publication.matchedIssue && (
          <span className="text-xs font-medium text-primary">
            {t("contains", { issue: publication.matchedIssue.name })}
          </span>
        )}
      </div>
    </article>
  );
}
