"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { OnOrderButton } from "@/components/catalog/on-order-button";
import { OwnButton } from "@/components/catalog/own-button";
import { PublicationCover } from "@/components/catalog/publication-cover";
import { WantButton } from "@/components/catalog/want-button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { PublicationDetail } from "@/server/schemas/catalog/publication-detail";

type PublicationVariantsProps = {
  publicationId: string;
  title: string;
  variants: PublicationDetail["variants"];
  /** Os SKUs das capas que quem vê tem. */
  ownedCovers: string[];
  /** Dessas, as que estão a caminho. */
  onOrderCovers: string[];
  /** Se a Publication está em pré-venda: marcar uma capa a põe a caminho. */
  preSale: boolean;
  /** Os SKUs das capas específicas que quem vê quer. */
  wantedCovers: string[];
  /** Se quem vê é um User: só ele vê "Quero" e "Tenho". */
  signedIn: boolean;
};

/**
 * As capas variantes em miniatura; tocar numa a abre ampliada, e o
 * "Quero" e o "Tenho" embaixo de cada uma (só para o User) valem para
 * aquela capa. Numa capa que se tem, o "Quero" vira a troca entre "Chegou"
 * e "A caminho". Sem variantes, a seção não aparece.
 */
export function PublicationVariants({
  publicationId,
  title,
  variants,
  ownedCovers,
  onOrderCovers,
  preSale,
  wantedCovers,
  signedIn,
}: PublicationVariantsProps) {
  const t = useTranslations("Publication.variants");
  const tCover = useTranslations("Publication");
  const tCollection = useTranslations("Collection");
  const tWishlist = useTranslations("Wishlist");
  const [open, setOpen] = useState<number | null>(null);
  if (variants.length === 0) return null;

  let selected: PublicationDetail["variants"][number] | null = null;
  if (open !== null) selected = variants[open] ?? null;
  const label = (index: number) => t("cover", { number: index + 1, title });

  return (
    <section
      aria-labelledby="publication-variants"
      className="flex flex-col gap-3"
    >
      <h2 id="publication-variants" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <ul className="flex flex-wrap gap-3">
        {variants.map((variant, index) => (
          <li key={variant.sku} className="flex w-24 flex-col gap-2">
            <button
              type="button"
              aria-label={label(index)}
              onClick={() => setOpen(index)}
              className="block w-24 rounded-[6px] outline-offset-2 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring"
            >
              <PublicationCover
                src={variant.coverUrl}
                title={title}
                fallbackLabel={tCover("noCover")}
                compact
                className="rounded-[6px]"
              />
            </button>
            {signedIn && (
              <div className="flex gap-2">
                {/* uma capa que se tem troca o "Quero" pela troca de estado */}
                {!ownedCovers.includes(variant.sku) && (
                  <WantButton
                    publicationId={publicationId}
                    wanted={wantedCovers.includes(variant.sku)}
                    coverSku={variant.sku}
                    label={tWishlist("wantVariant", { number: index + 1 })}
                  />
                )}
                {ownedCovers.includes(variant.sku) && (
                  <OnOrderButton
                    publicationId={publicationId}
                    coverSku={variant.sku}
                    onOrder={onOrderCovers.includes(variant.sku)}
                    variantNumber={index + 1}
                  />
                )}
                <OwnButton
                  publicationId={publicationId}
                  owned={ownedCovers.includes(variant.sku)}
                  onOrder={onOrderCovers.includes(variant.sku)}
                  preSale={preSale}
                  coverSku={variant.sku}
                  label={tCollection("ownVariant", { number: index + 1 })}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      <Dialog
        open={open !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setOpen(null);
        }}
      >
        <DialogContent
          closeLabel={t("close")}
          className="w-[min(90vw,calc(85vh*2/3))] max-w-none p-2"
        >
          {open !== null && selected && (
            <>
              <DialogTitle className="sr-only">{label(open)}</DialogTitle>
              <PublicationCover
                src={selected.coverUrl}
                title={title}
                alt={label(open)}
                fallbackLabel={tCover("noCover")}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
