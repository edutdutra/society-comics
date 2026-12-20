import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";

export type FilterOption = {
  value: string;
  label: string;
};

type FilterSelectProps = ComponentProps<"select"> & {
  /** O nome do filtro: o que o chip mostra sem valor, e o nome para leitores de tela. */
  label: string;
  /** A primeira opção, de valor vazio (ex.: "Todas as linhas"). */
  emptyOption: string;
  options: FilterOption[];
  /** O valor escolhido, para o chip mostrá-lo. */
  chosen: string;
  /**
   * Com valor, o chip fica em destaque e mostra "Nome: valor". Sem
   * destaque (a ordem), mostra só a opção escolhida.
   */
  highlight?: boolean;
};

/**
 * Um chip de seleção: o rótulo visível com o chevron, e por cima um
 * `<select>` nativo invisível, que abre a lista do sistema e cobre o chip
 * inteiro como alvo de toque. Os demais atributos vão para o `<select>`
 * (ex.: o `register` do react-hook-form).
 */
export function FilterSelect({
  label,
  emptyOption,
  options,
  chosen,
  highlight = true,
  ...select
}: FilterSelectProps) {
  const t = useTranslations("Filters");
  const option = options.find((item) => item.value === chosen);
  const active = highlight && option !== undefined;
  let display = label;
  if (option && highlight) {
    display = t("active", { label, value: option.label });
  }
  if (!highlight) display = option?.label ?? emptyOption;

  return (
    <div
      className={cn(
        "relative inline-flex h-11 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring sm:h-9",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card",
      )}
    >
      <span aria-hidden="true">{display}</span>
      <ChevronDownIcon aria-hidden="true" className="size-4" />
      <select
        {...select}
        aria-label={label}
        className="absolute -inset-px cursor-pointer appearance-none opacity-0"
      >
        <option value="">{emptyOption}</option>
        {options.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    </div>
  );
}
