import Link from "next/link";
import { useTranslations } from "next-intl";
import { PageMain } from "@/components/page-main";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  const t = useTranslations("NotFoundPage");
  return (
    <PageMain className="items-center justify-center gap-3 text-center">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="text-muted-foreground">{t("description")}</p>
      <Link href="/" className={buttonVariants({ className: "mt-2" })}>
        {t("backHome")}
      </Link>
    </PageMain>
  );
}
