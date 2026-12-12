import { getRequestConfig } from "next-intl/server";

// Por enquanto só pt-BR, sem rotas por idioma. Quando houver mais línguas,
// o locale passa a vir da rota ou de uma preferência do usuário.
export const defaultLocale = "pt-BR";

export default getRequestConfig(async () => ({
  locale: defaultLocale,
  messages: (await import(`../../messages/${defaultLocale}.json`)).default,
}));
