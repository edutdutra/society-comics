"use client";

import { useSearchParams } from "next/navigation";
import { type RefObject, useEffect } from "react";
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

  useEffect(() => {
    const input = inputRef.current;
    // o último texto do endereço posto no campo fica no próprio campo, que
    // dura mais que este componente (ele monta de novo ao navegar): repetir
    // o efeito com o mesmo texto não apaga o que se digitou
    if (!input || input.dataset.syncedText === text) return;
    // antes da primeira cópia, o que já foi digitado vale mais que o endereço
    const typedBeforeLoad =
      input.dataset.syncedText === undefined && input.value !== "";
    input.dataset.syncedText = text;
    if (!typedBeforeLoad) input.value = text;
  }, [text, inputRef]);

  return null;
}
