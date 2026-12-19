"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { PublicationCover } from "@/components/catalog/publication-cover";

type PublicationGalleryProps = {
  title: string;
  /** A capa principal primeiro, depois as variantes. */
  covers: (string | null)[];
};

/**
 * A capa em destaque e, quando há variantes, as miniaturas de todas as
 * capas. Tocar numa miniatura a põe em destaque.
 */
export function PublicationGallery({ title, covers }: PublicationGalleryProps) {
  const t = useTranslations("Publication");
  const [selected, setSelected] = useState(0);

  return (
    <div className="mx-auto flex w-full max-w-[280px] flex-col gap-4 sm:max-w-[320px] lg:mx-0 lg:max-w-none">
      <div data-slot="featured-cover">
        <PublicationCover
          src={covers[selected] ?? null}
          title={title}
          alt={t("coverAlt", { title })}
          fallbackLabel={t("noCover")}
        />
      </div>
      {covers.length > 1 && (
        <fieldset>
          <legend className="sr-only">{t("covers")}</legend>
          <div className="flex flex-wrap gap-2">
            {covers.map((cover, index) => (
              <button
                // a ordem das capas não muda: a posição identifica a capa
                // biome-ignore lint/suspicious/noArrayIndexKey: lista fixa
                key={index}
                type="button"
                aria-label={t("coverButton", { number: index + 1 })}
                aria-pressed={index === selected}
                onClick={() => setSelected(index)}
                className={cn(
                  "w-16 rounded-[6px] outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
                  index === selected && "outline-2 outline-primary",
                )}
              >
                <PublicationCover
                  src={cover}
                  title={title}
                  fallbackLabel={t("noCover")}
                  compact
                  className="rounded-[6px]"
                />
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
