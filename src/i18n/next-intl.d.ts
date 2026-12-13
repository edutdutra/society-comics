import type messages from "./messages/pt-BR.json";

// Tipa as chaves de tradução: t("Home.titel") vira erro de compilação.
declare module "next-intl" {
  interface AppConfig {
    Messages: typeof messages;
  }
}
