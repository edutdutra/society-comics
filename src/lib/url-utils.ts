/** Parâmetros de um endereço, como o Next os entrega a uma página. */
export type UrlParams<K extends string = string> = Partial<
  Record<K, string | string[] | null | undefined>
>;

export class UrlUtils {
  /**
   * O endereço `path` com os parâmetros, na ordem em que vêm. Um valor
   * `null` ou `undefined` fica de fora; uma lista repete o parâmetro. Sem
   * nenhum parâmetro, devolve só o `path`.
   */
  static href<K extends string>(path: string, params: UrlParams<K>): string {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries<
      string | string[] | null | undefined
    >(params)) {
      if (value === null || value === undefined) continue;
      for (const item of [value].flat()) search.append(key, item);
    }
    const query = search.toString();
    if (!query) return path;
    return `${path}?${query}`;
  }
}
