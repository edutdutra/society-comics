import type { ComponentProps } from "react";

type FilterToggleProps = ComponentProps<"input"> & {
  label: string;
};

/**
 * Um chip de alternância: uma caixa de seleção invisível por cima do
 * rótulo, como o `<select>` do `FilterSelect`. Os demais atributos vão para
 * a caixa (ex.: o `register` do react-hook-form).
 */
export function FilterToggle({ label, ...input }: FilterToggleProps) {
  return (
    <label className="relative inline-flex h-11 cursor-pointer items-center rounded-lg border border-border bg-card px-3 text-[13px] font-medium has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring sm:h-9">
      <input
        {...input}
        type="checkbox"
        className="absolute -inset-px cursor-pointer appearance-none opacity-0"
      />
      {label}
    </label>
  );
}
