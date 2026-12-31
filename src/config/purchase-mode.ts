/**
 * O Modo compra (spec 0005, "Páginas"): um cookie do aparelho, sem
 * `httpOnly`, ligado e desligado pelo front e lido pelo server, para a
 * tela já vir no modo certo. Vale até a pessoa desligar.
 */
export const PURCHASE_MODE_COOKIE = {
  name: "sc_purchase_mode",
  /** O valor do cookie com o modo ligado; desligado, o cookie não existe. */
  on: "1",
  /** Um ano, renovado a cada vez que se liga: na prática, até desligar. */
  maxAgeSeconds: 60 * 60 * 24 * 365,
} as const;
