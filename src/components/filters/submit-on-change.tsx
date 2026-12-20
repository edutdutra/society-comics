"use client";

import type { ChangeEvent, ReactNode } from "react";

type SubmitOnChangeProps = {
  children: ReactNode;
  className?: string;
};

/**
 * Envia o formulário de um campo assim que ele muda, para o filtro valer
 * sem um botão. Sem JavaScript, os campos continuam no formulário e vão
 * na próxima busca.
 */
export function SubmitOnChange({ children, className }: SubmitOnChangeProps) {
  const submit = (event: ChangeEvent<HTMLDivElement>) => {
    const field = event.target;
    if (
      field instanceof HTMLSelectElement ||
      field instanceof HTMLInputElement
    ) {
      field.form?.requestSubmit();
    }
  };

  return (
    <div className={className} onChange={submit}>
      {children}
    </div>
  );
}
