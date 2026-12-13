import Link from "next/link";
import { useTranslations } from "next-intl";

export default function NotFound() {
  const t = useTranslations("NotFoundPage");
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="opacity-70">{t("description")}</p>
      <Link href="/" className="mt-2 underline">
        {t("backHome")}
      </Link>
    </main>
  );
}
