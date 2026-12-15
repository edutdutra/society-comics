/**
 * `pnpm catalog:import <url> [--yes]`: importa Publications de uma fonte
 * para o Catalog (PRD 0001). É apresentação: escolhe o importador, pede
 * confirmação e traduz o plano, o relatório e os erros.
 */
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { createTranslator } from "next-intl";
import messages from "@/i18n/messages/pt-BR.json";
import { AppError, BadRequestError } from "@/server/errors";
import { closeServices, getServices } from "@/server/services";
import type {
  ImportFailure,
  ImportPlan,
  ImportReport,
} from "@/server/services/importer/importer-service";

const locale = "pt-BR";
const t = createTranslator({ locale, messages, namespace: "ImportCli" });
const tError = createTranslator({ locale, messages, namespace: "Errors" });

async function main(argv: string[]): Promise<number> {
  const args = readArgs(argv);
  if (!args) {
    console.error(t("usage"));
    return 1;
  }

  const url = parseUrl(args.url);
  const { importers } = await getServices();
  const importer = importers.find((candidate) => candidate.canHandle(url));
  if (!importer) {
    throw new BadRequestError(
      "import_url_unsupported",
      `No importer handles ${url.href}`,
      { context: { url: url.href } },
    );
  }

  console.info(t("fetching", { source: importer.source }));
  const plan = await importer.plan(url);
  printPlan(plan);

  if (plan.toImport.length === 0) {
    console.info(t("nothingToImport"));
    return 0;
  }
  if (!args.yes && !(await confirm(plan.toImport.length))) {
    console.info(t("cancelled"));
    return 0;
  }

  printReport(await importer.execute(plan), plan);
  return 0;
}

function readArgs(argv: string[]): { url: string; yes: boolean } | undefined {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { yes: { type: "boolean", short: "y", default: false } },
    });
    const [url, ...rest] = positionals;
    if (!url || rest.length > 0) return undefined;
    return { url, yes: values.yes };
  } catch {
    return undefined;
  }
}

function parseUrl(raw: string): URL {
  try {
    return new URL(raw);
  } catch (cause) {
    throw new BadRequestError("import_url_unsupported", `Invalid URL: ${raw}`, {
      cause,
      context: { url: raw },
    });
  }
}

async function confirm(count: number): Promise<boolean> {
  const readline = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await readline.question(t("confirm", { count }));
    return answer.trim().toLowerCase() === t("confirmYes");
  } finally {
    readline.close();
  }
}

function printPlan(plan: ImportPlan) {
  console.info(t("planFound", { count: plan.found }));
  console.info(`  ${t("planExisting", { count: plan.existing.length })}`);
  console.info(`  ${t("planToImport", { count: plan.toImport.length })}`);
  if (plan.failures.length > 0) {
    console.info(`  ${t("planFailures", { count: plan.failures.length })}`);
    printSection("failures", plan.failures.map(failureLine));
  }
}

function printReport(report: ImportReport, plan: ImportPlan) {
  printSection(
    "created",
    report.created.map((ref) => t("item", ref)),
  );
  printSection(
    "existing",
    report.existing.map((ref) => t("item", ref)),
  );
  printSection(
    "pending",
    report.pending.map(({ unparsed, ...ref }) =>
      unparsed.length > 0
        ? t("pendingItem", { ...ref, unparsed: unparsed.join(" | ") })
        : t("pendingItemNoIssues", ref),
    ),
  );
  printSection(
    "preSale",
    report.preSale.map(({ releaseDate, ...ref }) =>
      releaseDate
        ? t("preSaleItem", { ...ref, releaseDate })
        : t("preSaleItemNoDate", ref),
    ),
  );
  printSection(
    "missingFields",
    report.missingFields.map(({ fields, ...ref }) =>
      t("missingFieldsItem", { ...ref, fields: fields.join(", ") }),
    ),
  );
  // as falhas do plano já apareceram antes da confirmação
  const newFailures = report.failures.filter(
    (failure) => !plan.failures.includes(failure),
  );
  printSection("failures", newFailures.map(failureLine));
}

type Section =
  | "created"
  | "existing"
  | "pending"
  | "preSale"
  | "missingFields"
  | "failures";

function printSection(section: Section, lines: string[]) {
  if (lines.length === 0) return;
  console.info(`\n${t(section, { count: lines.length })}`);
  for (const line of lines) console.info(`  - ${line}`);
}

function failureLine({ sku, title, code, fields }: ImportFailure): string {
  const item =
    sku && title
      ? t("item", { sku, title })
      : (sku ?? title ?? t("unknownItem"));
  const fieldNames = fields ? ` (${Object.keys(fields).join(", ")})` : "";
  return t("failureItem", { item, reason: `${tError(code)}${fieldNames}` });
}

function printError(error: unknown) {
  if (error instanceof AppError) {
    console.error(t("error", { message: tError(error.code) }));
    return;
  }
  console.error(error);
  console.error(t("error", { message: tError("internal_error") }));
}

main(process.argv.slice(2))
  .catch((error: unknown) => {
    printError(error);
    return 1;
  })
  .then(async (code) => {
    // sem process.exit: ele cortaria a saída ainda no buffer
    process.exitCode = code;
    await closeServices();
  });
