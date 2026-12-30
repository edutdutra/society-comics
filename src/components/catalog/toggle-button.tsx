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

/** Ligado, nas duas formas: preenchido em `primary`. */
const PRESSED =
  "aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/80";

type ToggleButtonProps = {
  icon: LucideIcon;
  /** O nome acessível ("Tenho", "Quero", "Tenho a capa variante 2"). */
  label: string;
  /** O texto ao lado do ícone; sem ele, o botão é redondo, só com o ícone. */
  text?: string;
  /** A dica do hover: o que o toque faz com o botão desligado e ligado. */
  hints: { off: string; on: string };
  pressed: boolean;
  pending: boolean;
  onToggle: () => void;
  className?: string;
};

/**
 * Um botão de alternância de "Tenho" ou "Quero": desligado em `card`,
 * ligado preenchido em `primary`. Fica sem esmaecer enquanto a escrita
 * corre, porque o estado já mudou na hora. Com o ponteiro em cima, uma
 * dica diz o que o toque faz.
 */
export function ToggleButton({
  icon: Icon,
  label,
  text,
  hints,
  pressed,
  pending,
  onToggle,
  className,
}: ToggleButtonProps) {
  const hint = pressed ? hints.on : hints.off;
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
            onClick={onToggle}
            className={cn(look, PRESSED, "disabled:opacity-100", className)}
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
