"use client";

import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** Quanto o ponteiro espera sobre o botão até a dica abrir, em ms. */
const HINT_DELAY = 300;

/** Redondo, só com o ícone, sobre a capa do cartão: fundo `card` a 90%. */
const ROUND =
  "rounded-full border-border bg-card/90 text-foreground shadow-card backdrop-blur-sm hover:bg-card";

/** Com o texto ao lado do ícone, na página da Publication. */
const LABELED = "border-border bg-card text-foreground hover:bg-muted";

type ActionButtonProps = {
  icon: LucideIcon;
  /** O nome acessível ("Tenho", "Chegou", "Tenho a capa variante 2"). */
  label: string;
  /** O texto ao lado do ícone; sem ele, o botão é redondo, só com o ícone. */
  text?: string;
  /** A dica do hover: o que o toque faz. */
  hint: string;
  /** Se é de alternância, se está ligado; sem o valor, não tem `aria-pressed`. */
  pressed?: boolean;
  pending: boolean;
  onClick: () => void;
  className?: string;
};

/**
 * Um botão das ações de uma capa ("Quero", "Tenho", "Chegou"): redondo
 * sobre a capa do cartão, ou com o texto na página da Publication, em
 * `card`. Fica sem esmaecer enquanto a escrita corre, porque a tela já
 * mudou na hora. Com o ponteiro em cima, uma dica diz o que o toque faz.
 */
export function ActionButton({
  icon: Icon,
  label,
  text,
  hint,
  pressed,
  pending,
  onClick,
  className,
}: ActionButtonProps) {
  let size: "icon" | "default" = "icon";
  let look = ROUND;
  if (text !== undefined) {
    size = "default";
    look = LABELED;
  }
  return (
    <Tooltip>
      <TooltipTrigger
        delay={HINT_DELAY}
        render={
          <Button
            size={size}
            aria-label={label}
            aria-pressed={pressed}
            disabled={pending}
            onClick={onClick}
            className={cn(look, "disabled:opacity-100", className)}
          />
        }
      >
        <Icon aria-hidden="true" className="size-5" />
        {text}
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}
