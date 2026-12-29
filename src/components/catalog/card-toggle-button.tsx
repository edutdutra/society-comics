"use client";

import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

type CardToggleButtonProps = {
  icon: LucideIcon;
  /** O nome acessível ("Tenho", "Quero"). */
  label: string;
  pressed: boolean;
  pending: boolean;
  onToggle: () => void;
};

/**
 * Um botão de alternância redondo sobre a capa do cartão: fundo `card` a
 * 90% quando desligado e preenchido em `primary` quando ligado. Fica sem
 * esmaecer enquanto a escrita corre, porque o estado já mudou na hora.
 */
export function CardToggleButton({
  icon: Icon,
  label,
  pressed,
  pending,
  onToggle,
}: CardToggleButtonProps) {
  return (
    <Button
      size="icon"
      aria-label={label}
      aria-pressed={pressed}
      disabled={pending}
      onClick={onToggle}
      className="rounded-full border-border bg-card/90 text-foreground shadow-card backdrop-blur-sm hover:bg-card aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/80 disabled:opacity-100"
    >
      <Icon aria-hidden="true" className="size-5" />
    </Button>
  );
}
