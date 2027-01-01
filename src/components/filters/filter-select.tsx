import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";

export type FilterOption = {
  value: string;
  label: string;
  /** O grupo da opção na lista (`<optgroup>`); as de um grupo vêm juntas. */
  group?: string;
};

type FilterSelectProps = ComponentProps<"select"> & {
  /** O nome do filtro: o que o chip mostra sem valor, e o nome para leitores de tela. */
  label: string;
  /** A primeira opção, de valor vazio (ex.: "Todas as coleções"). */
  emptyOption: string;
  options: FilterOption[];
  /** O valor escolhido, para o chip mostrá-lo. */
  chosen: string;
  /**
   * Com valor, o chip fica em destaque e mostra "Nome: valor". Sem
   * destaque (a ordem), mostra só a opção escolhida.
   */
  highlight?: boolean;
  /** A largura fixa do chip em destaque (ex.: `w-64`); o texto que não cabe ganha reticências. */
  width?: string;
};

/**
 * Um chip de seleção: o rótulo visível com o chevron, e por cima um
 * `<select>` nativo invisível, que abre a lista do sistema e cobre o chip
 * inteiro como alvo de toque. Os demais atributos vão para o `<select>`
 * (ex.: o `register` do react-hook-form). O tamanho não muda com a
 * escolha: o chip em destaque tem a largura `width`, e o sem destaque, a
 * da opção mais longa.
 */
export function FilterSelect({
  label,
  emptyOption,
  options,
  chosen,
  highlight = true,
  width,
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
  // sem destaque, todas as opções ocupam a mesma célula, invisíveis: o chip fica com a largura da maior
  let sizers: string[] = [];
  if (!highlight) sizers = [emptyOption, ...options.map((item) => item.label)];

  return (
    <div
      className={cn(
        "relative inline-flex h-11 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring sm:h-9",
        highlight && width,
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card",
      )}
    >
      <span aria-hidden="true" className="grid min-w-0 flex-1">
        <span className="col-start-1 row-start-1 truncate">{display}</span>
        {sizers.map((text) => (
          <span key={text} className="invisible col-start-1 row-start-1">
            {text}
          </span>
        ))}
      </span>
      <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0" />
      <select
        {...select}
        aria-label={label}
        className="absolute -inset-px cursor-pointer appearance-none opacity-0"
      >
        <option value="">{emptyOption}</option>
        {groupsOf(options).map(({ group, items }) => {
          const rendered = items.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ));
          if (group === undefined) return rendered;
          return (
            <optgroup key={group} label={group}>
              {rendered}
            </optgroup>
          );
        })}
      </select>
    </div>
  );
}

/** As opções em grupos, na ordem em que cada grupo aparece; as sem grupo formam um grupo sem nome. */
function groupsOf(
  options: FilterOption[],
): { group: string | undefined; items: FilterOption[] }[] {
  const groups = new Map<string | undefined, FilterOption[]>();
  for (const option of options) {
    const items = groups.get(option.group);
    if (items) items.push(option);
    else groups.set(option.group, [option]);
  }
  return [...groups].map(([group, items]) => ({ group, items }));
}
