import { useTranslations } from "next-intl";
import { PageMain } from "@/components/page-main";

export default function Home() {
  const t = useTranslations("Home");
  return (
    <PageMain className="gap-2">
      <h1 className="text-2xl font-bold sm:text-[28px]">{t("title")}</h1>
      <p className="text-muted-foreground">{t("tagline")}</p>
    </PageMain>
  );
}
