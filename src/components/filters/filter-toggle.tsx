type FilterToggleProps = {
  /** O parâmetro do endereço, que vai com o valor `1` quando ligado. */
  name: string;
  /** O formulário de que o campo faz parte, quando fica fora dele. */
  form?: string;
  label: string;
  checked: boolean;
};

/**
 * Um chip de alternância: uma caixa de seleção invisível por cima do
 * rótulo, como o `<select>` do `FilterSelect`.
 */
export function FilterToggle({
  name,
  form,
  label,
  checked,
}: FilterToggleProps) {
  return (
    <label className="relative inline-flex h-11 cursor-pointer items-center rounded-lg border border-border bg-card px-3 text-[13px] font-medium has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring sm:h-9">
      <input
        type="checkbox"
        name={name}
        form={form}
        value="1"
        defaultChecked={checked}
        className="absolute -inset-px cursor-pointer appearance-none opacity-0"
      />
      {label}
    </label>
  );
}
