export class DateUtils {
  /**
   * Uma data sem hora (`2026-10-05`) por extenso, no idioma `locale`:
   * "5 de outubro de 2026". Formata em UTC, para o fuso não mudar o dia.
   */
  static toLongDate(isoDate: string, locale: string): string {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
      timeZone: "UTC",
    }).format(new Date(`${isoDate}T00:00:00Z`));
  }
}
