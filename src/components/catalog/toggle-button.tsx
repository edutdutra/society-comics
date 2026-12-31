"use client";

import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import { ActionButton } from "@/components/catalog/action-button";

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
 * ligado preenchido em `primary` (`aria-pressed`).
 */
export function ToggleButton({
  hints,
  pressed,
  onToggle,
  className,
  ...props
}: ToggleButtonProps) {
  let hint = hints.off;
  if (pressed) hint = hints.on;
  return (
    <ActionButton
      {...props}
      hint={hint}
      pressed={pressed}
      onClick={onToggle}
      className={cn(PRESSED, className)}
    />
  );
}
