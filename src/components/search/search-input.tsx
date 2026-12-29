import { SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { Input } from "@/components/ui/input";
import { LIST_PARAMS } from "@/config/list-params";

type SearchInputProps = {
  /** Para o `SearchTextSync` pôr no campo o texto do endereço. */
  ref?: Ref<HTMLInputElement>;
};

/** O campo da busca de Publicações, com a lupa e o rótulo para leitores de tela. */
export function SearchInput({ ref }: SearchInputProps) {
  const t = useTranslations("Header");
  return (
    <>
      <label htmlFor="site-search" className="sr-only">
        {t("searchLabel")}
      </label>
      <div className="relative">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={ref}
          id="site-search"
          type="search"
          name={LIST_PARAMS.text}
          placeholder={t("searchPlaceholder")}
          className="pl-10"
        />
      </div>
    </>
  );
}
