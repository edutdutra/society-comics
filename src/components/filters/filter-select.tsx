import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";

export type FilterOption = {
  value: string;
  label: string;
};

type FilterSelectProps = {
  /** O parâmetro do endereço. */
  name: string;
  /** O formulário de que o campo faz parte, quando fica fora dele. */
  form?: string;
  /** O nome do campo para leitores de tela. */
  label: string;
  /** O que o chip mostra: o nome do filtro, ou ele com o valor escolhido. */
  display: string;
  /** Destaca o chip: há um valor escolhido. */
  active: boolean;
  /** A primeira opção, de valor vazio (ex.: "Todas as linhas"). */
  emptyOption: string;
  options: FilterOption[];
  value?: string;
};

/**
 * Um chip de seleção: o rótulo visível com o chevron, e por cima um
 * `<select>` nativo invisível, que abre a lista do sistema e funciona sem
 * JavaScript.
 */
export function FilterSelect({
  name,
  form,
  label,
  display,
  active,
  emptyOption,
  options,
  value = "",
}: FilterSelectProps) {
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
        name={name}
        form={form}
        aria-label={label}
        defaultValue={value}
        className="absolute -inset-px cursor-pointer appearance-none opacity-0"
      >
        <option value="">{emptyOption}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
