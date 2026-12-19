"use client";

import { useSearchParams } from "next/navigation";
import { SearchInput } from "@/components/search/search-input";

/**
 * O campo da busca com o texto que está no endereço (`?busca=`). Muda junto
 * com o endereço, inclusive ao voltar no navegador.
 */
export function SearchField() {
  const text = useSearchParams().get("busca") ?? "";
  // a chave recria o campo quando o endereço muda: `defaultValue` só vale na montagem
  return <SearchInput key={text} defaultValue={text} />;
}
