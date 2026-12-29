import { SUPPORT_PORT } from "./fixtures";

const SUPPORT = `http://localhost:${SUPPORT_PORT}`;

/** Volta o Catalog às Publications de teste. */
export async function useDefaultCatalog() {
  await fetch(`${SUPPORT}/catalogo/padrao`, { method: "POST" });
}

/** Esvazia a Collection e a Wishlist. */
export async function clearPersonalData() {
  await fetch(`${SUPPORT}/pessoal/vazio`, { method: "POST" });
}

/** Esvazia o Catalog. */
export async function useEmptyCatalog() {
  await fetch(`${SUPPORT}/catalogo/vazio`, { method: "POST" });
}
