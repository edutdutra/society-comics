"use client";

import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useId, useState } from "react";
import { useInvite } from "@/components/people/use-invite";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** "Convidar": o e-mail da conta Google da pessoa, que já pode entrar depois. */
export function InviteForm() {
  const t = useTranslations("People.invite");
  const invite = useInvite();
  const [email, setEmail] = useState("");
  const inputId = useId();
  const hintId = useId();
  let action = t("submit");
  if (invite.isPending) action = t("submitting");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    invite.mutate(email, { onSuccess: () => setEmail("") });
  };

  return (
    <section aria-labelledby="invite-title" className="flex flex-col gap-3">
      <h2 id="invite-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <form onSubmit={submit} className="flex max-w-xl flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          {t("label")}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id={inputId}
            type="email"
            required
            autoComplete="off"
            placeholder={t("placeholder")}
            aria-describedby={hintId}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" disabled={invite.isPending}>
            <UserPlus aria-hidden="true" />
            {action}
          </Button>
        </div>
        <p id={hintId} className="text-xs text-muted-foreground">
          {t("hint")}
        </p>
      </form>
    </section>
  );
}
