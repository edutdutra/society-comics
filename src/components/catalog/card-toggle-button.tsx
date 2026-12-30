"use client";

import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** Quanto o ponteiro espera sobre o botão até a dica abrir, em ms. */
const HINT_DELAY = 300;

type CardToggleButtonProps = {
  icon: LucideIcon;
  /** O nome acessível ("Tenho", "Quero"). */
  label: string;
  /** A dica do hover: o que o toque faz com o botão desligado e ligado. */
  hints: { off: string; on: string };
  pressed: boolean;
  pending: boolean;
  onToggle: () => void;
};

/**
 * Um botão de alternância redondo sobre a capa do cartão: fundo `card` a
 * 90% quando desligado e preenchido em `primary` quando ligado. Fica sem
 * esmaecer enquanto a escrita corre, porque o estado já mudou na hora. Com
 * o ponteiro em cima, uma dica diz o que o toque faz.
 */
export function CardToggleButton({
  icon: Icon,
  label,
  hints,
  pressed,
  pending,
  onToggle,
}: CardToggleButtonProps) {
  const hint = pressed ? hints.on : hints.off;
  return (
    <Tooltip>
      <TooltipTrigger
        delay={HINT_DELAY}
        render={
          <Button
            size="icon"
            aria-label={label}
            aria-pressed={pressed}
            disabled={pending}
            onClick={onToggle}
            className="rounded-full border-border bg-card/90 text-foreground shadow-card backdrop-blur-sm hover:bg-card aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/80 disabled:opacity-100"
          />
        }
      >
        <Icon aria-hidden="true" className="size-5" />
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}
