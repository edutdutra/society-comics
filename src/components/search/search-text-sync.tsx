"use client";

import { useSearchParams } from "next/navigation";
import { type RefObject, useEffect, useRef } from "react";
import { LIST_PARAMS } from "@/config/list-params";

type SearchTextSyncProps = {
  /** O campo da busca. */
  inputRef: RefObject<HTMLInputElement | null>;
};

/**
 * Põe no campo da busca o texto que está no endereço (`?busca=`), e o troca
 * quando o endereço muda, inclusive ao voltar no navegador. Não desenha
 * nada: o campo é sempre o mesmo elemento, e o que a pessoa digitou antes
 * de a página carregar não se perde.
 */
export function SearchTextSync({ inputRef }: SearchTextSyncProps) {
  const text = useSearchParams().get(LIST_PARAMS.text) ?? "";
  // o último texto do endereço já posto no campo: repetir o efeito com o
  // mesmo texto (como o modo estrito do React faz) não apaga o que se digitou
  const synced = useRef<string | null>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input || synced.current === text) return;
    // na primeira vez, o que já foi digitado vale mais que o endereço
    const typedBeforeLoad = synced.current === null && input.value !== "";
    synced.current = text;
    if (!typedBeforeLoad) input.value = text;
  }, [text, inputRef]);

  return null;
}
