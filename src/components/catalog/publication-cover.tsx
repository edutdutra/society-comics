"use client";

import { cn } from "cn";
import Image from "next/image";
import { useState } from "react";

type PublicationCoverProps = {
  src: string | null;
  title: string;
  /** O texto da capa padrão ("Capa indisponível"). */
  fallbackLabel: string;
  /** Vazio quando o título já aparece ao lado, como no cartão. */
  alt?: string;
  /** Miniatura: a capa padrão fica só com a cor, sem texto. */
  compact?: boolean;
  /** Há botões sobre o pé da capa (o cartão): o texto da capa padrão sobe para não ficar sob eles. */
  withActions?: boolean;
  className?: string;
};

/**
 * A capa de uma Publication, em 2:3, carregada direto do site da fonte:
 * sem o otimizador do Next, que guardaria cópias das imagens. Sem capa, ou
 * se ela falha, a mesma caixa mostra a capa padrão.
 */
export function PublicationCover({
  src,
  title,
  fallbackLabel,
  alt = "",
  compact = false,
  withActions = false,
  className,
}: PublicationCoverProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && src !== failedSrc;

  return (
    <div
      data-slot="cover"
      className={cn(
        "relative aspect-[2/3] w-full overflow-hidden rounded-sm bg-muted",
        className,
      )}
    >
      {showImage ? (
        <Image
          src={src}
          alt={alt}
          fill
          unoptimized
          className="object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <div
          role="img"
          aria-label={fallbackLabel}
          className={cn(
            "flex size-full flex-col justify-end gap-1 bg-brand-soft p-3.5 text-brand-soft-foreground",
            withActions && "pb-16",
          )}
        >
          {!compact && (
            <>
              <span className="line-clamp-4 font-heading text-[17px] leading-tight font-bold">
                {title}
              </span>
              <span className="text-[11px] font-medium tracking-wide uppercase">
                {fallbackLabel}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
