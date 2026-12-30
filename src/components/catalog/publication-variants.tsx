"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { OwnButton } from "@/components/catalog/own-button";
import { PublicationCover } from "@/components/catalog/publication-cover";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { PublicationDetail } from "@/server/schemas/catalog/publication-detail";

type PublicationVariantsProps = {
  publicationId: string;
  title: string;
  variants: PublicationDetail["variants"];
  /** Os SKUs das capas que quem vê tem. */
  ownedCovers: string[];
};

/**
 * As capas variantes em miniatura; tocar numa a abre ampliada, e o
 * "Tenho" embaixo de cada uma marca aquela capa. Sem variantes, a seção não
 * aparece.
 */
export function PublicationVariants({
  publicationId,
  title,
  variants,
  ownedCovers,
}: PublicationVariantsProps) {
  const t = useTranslations("Publication.variants");
  const tCover = useTranslations("Publication");
  const tCollection = useTranslations("Collection");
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
            <OwnButton
              publicationId={publicationId}
              owned={ownedCovers.includes(variant.sku)}
              coverSku={variant.sku}
              labeled
              label={tCollection("ownVariant", { number: index + 1 })}
              className="w-full"
            />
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
