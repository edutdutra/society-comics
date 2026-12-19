import { SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";

type SearchInputProps = {
  /** O texto já buscado, que o campo mostra. */
  defaultValue?: string;
};

/** O campo da busca de Publicações, com a lupa e o rótulo para leitores de tela. */
export function SearchInput({ defaultValue = "" }: SearchInputProps) {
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
          id="site-search"
          type="search"
          name="busca"
          defaultValue={defaultValue}
          placeholder={t("searchPlaceholder")}
          className="pl-10"
        />
      </div>
    </>
  );
}
