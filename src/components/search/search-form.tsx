"use client";

import Form from "next/form";
import { usePathname } from "next/navigation";
import { Suspense, useRef } from "react";
import { SearchInput } from "@/components/search/search-input";
import { SearchTextSync } from "@/components/search/search-text-sync";
import { LIST_SCOPES } from "@/config/list-scopes";

/** A largura do formulário da busca: no celular, a linha inteira. */
export const SEARCH_FORM_CLASS = "w-full sm:w-auto sm:flex-1";

/** Os endereços das listas, que buscam em si mesmas. */
const LIST_PATHS: string[] = Object.values(LIST_SCOPES).map(({ path }) => path);

/**
 * O formulário GET da busca (`?busca=`), que funciona sem JavaScript. Numa
 * lista, busca nela mesma ("Minha coleção" busca na Collection); fora
 * delas, em "Publicações".
 *
 * O endereço pode só existir na requisição (uma rota com id): fica dentro
 * de `<Suspense>`, com o formulário para "Publicações" de fallback. O texto
 * buscado sempre espera a requisição, e por isso vem à parte
 * (`SearchTextSync`), sem trocar o campo.
 */
export function SearchForm() {
  const pathname = usePathname();
  const inputRef = useRef<HTMLInputElement>(null);
  let action = LIST_SCOPES.catalog.path;
  if (LIST_PATHS.includes(pathname)) action = pathname;
  return (
    <Form action={action} role="search" className={SEARCH_FORM_CLASS}>
      <SearchInput ref={inputRef} />
      <Suspense fallback={null}>
        <SearchTextSync inputRef={inputRef} />
      </Suspense>
    </Form>
  );
}
