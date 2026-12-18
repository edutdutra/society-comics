/**
 * `pnpm catalog:import <url> [--yes]`: importa Publications de uma fonte
 * para o Catalog (PRD 0001). É apresentação: escolhe o importador, pede
 * confirmação e escreve o plano, o relatório e os erros. Os textos ficam
 * aqui mesmo; só os erros vêm traduzidos do `pt-BR.json`, pelo `code`.
 */
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { createTranslator } from "next-intl";
import messages from "@/i18n/messages/pt-BR.json";
import { RegexUtils } from "@/lib/regex-utils";
import { AppError, BadRequestError } from "@/server/errors";
import { closeServices, getServices } from "@/server/services";
import type {
  ImportFailure,
  ImportPlan,
  ImportReport,
} from "@/server/services/importer/importer-service";

const tError = createTranslator({
  locale: "pt-BR",
  messages,
  namespace: "Errors",
});

const CONFIRM_YES = "s";

async function main(argv: string[]): Promise<number> {
  const args = readArgs(argv);
  if (!args) {
    console.error("Uso: pnpm catalog:import <url> [--yes]");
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

  console.info(`Buscando em ${importer.source}...`);
  const plan = await importer.plan(url);
  printPlan(plan);

  const variants = variantsToAdd(plan);
  const takeOvers = plan.toTakeOver.length;
  if (plan.toImport.length === 0 && variants === 0 && takeOvers === 0) {
    console.info("Nada a importar. Nada foi gravado.");
    return 0;
  }
  const confirmed =
    args.yes || (await confirm(plan.toImport.length, variants, takeOvers));
  if (!confirmed) {
    console.info("Importação cancelada. Nada foi gravado.");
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
    // uma URL não tem barra invertida; ela vem do link copiado como markdown
    return new URL(raw.replace(RegexUtils.BACKSLASH_ESCAPE, "$1"));
  } catch (cause) {
    throw new BadRequestError("import_url_unsupported", `Invalid URL: ${raw}`, {
      cause,
      context: { url: raw },
    });
  }
}

async function confirm(
  count: number,
  variants: number,
  takeOvers: number,
): Promise<boolean> {
  const readline = createInterface({ input: stdin, output: stdout });
  const what = [
    count > 0 && publications(count),
    variants > 0 && variantCovers(variants),
    takeOvers > 0 && mainCovers(takeOvers),
  ]
    .filter(Boolean)
    .join(" e ");
  try {
    const answer = await readline.question(
      `Importar ${what}? (${CONFIRM_YES}/N) `,
    );
    return answer.trim().toLowerCase() === CONFIRM_YES;
  } finally {
    readline.close();
  }
}

function printPlan(plan: ImportPlan) {
  console.info(
    plan.found === 0
      ? "Nenhuma Publication encontrada"
      : `${publications(plan.found)} ${plan.found === 1 ? "encontrada" : "encontradas"}`,
  );
  if (plan.ignoredFilters.length > 0) {
    console.warn(
      "  Aviso: filtros que o importador não sabe aplicar foram ignorados, então pode haver mais Publications do que o site mostra:",
    );
    for (const { param, value } of plan.ignoredFilters) {
      console.warn(`    - ${param}=${value}`);
    }
  }
  console.info(`  Já no Catalog: ${plan.existing.length}`);
  console.info(`  A importar: ${plan.toImport.length}`);
  console.info(`  Capas variantes a acrescentar: ${variantsToAdd(plan)}`);
  console.info(`  Capas principais a receber: ${plan.toTakeOver.length}`);
  if (plan.failures.length > 0) {
    console.info(`  Com falha: ${plan.failures.length}`);
    printSection("Falhas", plan.failures.map(failureLine));
  }
}

function printReport(report: ImportReport, plan: ImportPlan) {
  printSection("Novas", report.created.map(item));
  printSection("Já existiam", report.existing.map(item));
  printSection("Capas variantes acrescentadas", report.variantsAdded.map(item));
  printSection("Capa principal recebida", report.takenOver.map(item));
  printSection(
    "Pendentes",
    report.pending.map(({ unparsed, ...ref }) =>
      unparsed.length > 0
        ? `${item(ref)}: não interpretado: ${unparsed.join(" | ")}`
        : `${item(ref)}: nenhuma Issue reconhecida`,
    ),
  );
  printSection(
    "Em pré-venda",
    report.preSale.map(({ releaseDate, ...ref }) =>
      releaseDate
        ? `${item(ref)} (lançamento: ${releaseDate})`
        : `${item(ref)} (sem data de lançamento)`,
    ),
  );
  printSection(
    "Com dados faltando",
    report.missingFields.map(
      ({ fields, ...ref }) => `${item(ref)}: ${fields.join(", ")}`,
    ),
  );
  // as falhas do plano já apareceram antes da confirmação
  const newFailures = report.failures.filter(
    (failure) => !plan.failures.includes(failure),
  );
  printSection("Falhas", newFailures.map(failureLine));
}

function printSection(title: string, lines: string[]) {
  if (lines.length === 0) return;
  console.info(`\n${title} (${lines.length})`);
  for (const line of lines) console.info(`  - ${line}`);
}

function failureLine({ sku, title, code, fields }: ImportFailure): string {
  const label =
    sku && title
      ? item({ sku, title })
      : (sku ?? title ?? "(sem identificação)");
  const fieldNames = fields ? ` (${Object.keys(fields).join(", ")})` : "";
  return `${label}: ${tError(code)}${fieldNames}`;
}

function item({ sku, title }: { sku: string; title: string }): string {
  return `${sku} · ${title}`;
}

/** As Variants do plano: as das Publications novas e as das que já existem. */
function variantsToAdd(plan: ImportPlan): number {
  const inNew = plan.toImport.reduce(
    (sum, { variants }) => sum + variants.length,
    0,
  );
  return inNew + plan.toAddVariant.length;
}

function variantCovers(count: number): string {
  return `${count} ${count === 1 ? "capa variante" : "capas variantes"}`;
}

function mainCovers(count: number): string {
  return `${count} ${count === 1 ? "capa principal" : "capas principais"}`;
}

function publications(count: number): string {
  return `${count} ${count === 1 ? "Publication" : "Publications"}`;
}

function printError(error: unknown) {
  if (error instanceof AppError) {
    console.error(`Erro: ${tError(error.code)}`);
    const collection = error.context?.collection;
    if (typeof collection === "string") {
      console.error(`  Coleção: ${collection}`);
    }
    return;
  }
  console.error(error);
  console.error(`Erro: ${tError("internal_error")}`);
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
