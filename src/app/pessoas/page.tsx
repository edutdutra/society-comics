import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { PageMain } from "@/components/page-main";
import { PeopleContent } from "@/components/people/people-content";
import { PeopleSkeleton } from "@/components/people/people-skeleton";

/** "Pessoas": o Admin convida e remove o acesso de quem usa o app. */
export default function PeoplePage() {
  const t = useTranslations("People");
  return (
    <PageMain className="gap-8">
      <h1 className="text-2xl font-bold sm:text-[28px]">{t("title")}</h1>
      <Suspense fallback={<PeopleSkeleton />}>
        <PeopleContent />
      </Suspense>
    </PageMain>
  );
}
