"use client";

import { useEffect } from "react";

type OmitEmptyFieldsProps = {
  /** O `id` do formulário. */
  formId: string;
};

/**
 * Tira do endereço os campos vazios do formulário (`?busca=&linha=`): o
 * `<Form>` do Next monta a URL com `new FormData(form)`, que dispara o
 * evento `formdata`. Sem JavaScript eles vão vazios, e a página os ignora.
 */
export function OmitEmptyFields({ formId }: OmitEmptyFieldsProps) {
  useEffect(() => {
    const form = document.getElementById(formId);
    if (!(form instanceof HTMLFormElement)) return;

    const omit = (event: FormDataEvent) => {
      for (const [name, value] of [...event.formData]) {
        if (value === "") event.formData.delete(name);
      }
    };
    form.addEventListener("formdata", omit);
    return () => form.removeEventListener("formdata", omit);
  }, [formId]);

  return null;
}
