import { TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";

type PendingNoticeProps = {
  /** Os trechos do "Conteúdo original" que não foram interpretados. */
  unparsed: string[];
};

/** O aviso de Pending Publication: a lista de edições originais pode estar incompleta. */
export function PendingNotice({ unparsed }: PendingNoticeProps) {
  const t = useTranslations("Publication.pendingNotice");
  return (
    <aside
      role="note"
      aria-labelledby="pending-notice"
      className="flex gap-3 rounded-lg bg-pending p-4 text-pending-foreground"
    >
      <TriangleAlertIcon
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0"
      />
      <div className="flex flex-col gap-2">
        <h2 id="pending-notice" className="font-sans text-base font-semibold">
          {t("title")}
        </h2>
        {unparsed.length === 0 && <p>{t("noIssues")}</p>}
        {unparsed.length > 0 && (
          <>
            <p>{t("description")}</p>
            <ul className="list-disc pl-5">
              {unparsed.map((excerpt) => (
                <li key={excerpt}>{excerpt}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </aside>
  );
}
