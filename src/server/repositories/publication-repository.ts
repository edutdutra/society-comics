import type { Db, ObjectId } from "mongodb";
import { z } from "zod";
import { RegexUtils } from "@/lib/regex-utils";
import { TextUtils } from "@/lib/text-utils";
import { validate } from "@/server/errors";
import {
  BaseRepository,
  type NewDocument,
} from "@/server/repositories/base-repository";
import {
  type PriceEntry,
  PriceEntrySchema,
  type Publication,
  PublicationSchema,
  type PublicationSearch,
  type Variant,
  VariantSchema,
} from "@/server/schemas/models/publication";

/** O que quem chama entrega para criar uma Publication: sem os campos de busca, que o repositório calcula. */
export type NewPublication = NewDocument<Publication, "search">;

/** Os dados que trocam com o produto que fornece a Publication. */
export type SourceData = Omit<NewPublication, "variants" | "prices">;

const SourceDataSchema = PublicationSchema.omit({
  _id: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  variants: true,
  prices: true,
  search: true,
});

/** Os campos de onde saem as palavras de busca. */
type SearchSource = Pick<
  Publication,
  "title" | "publisherCollection" | "authors" | "contents" | "isbn"
>;

export class PublicationRepository extends BaseRepository<
  Publication,
  "search"
> {
  constructor(db: Db) {
    super(db, "publications", PublicationSchema);
  }

  async ensureIndexes() {
    // Não é índice de busca: é a trava que impede duas Publications com o
    // mesmo código-base quando duas importações gravam ao mesmo tempo.
    await this.collection.createIndexes([
      { key: { "source.name": 1, "source.code": 1 }, unique: true },
      // a busca por palavras: cada termo é uma entrada do índice (ADR 0005)
      { key: { "search.terms": 1 } },
      // a busca por Issue: as Publications que reúnem as Issues achadas
      { key: { "contents.issueId": 1 } },
      // as vizinhas na Publisher Collection, na página da Publication
      { key: { "publisherCollection.code": 1, "search.number": 1 } },
    ]);
  }

  /** Os campos de busca, recalculados a partir do próprio documento a cada escrita. */
  protected override derive(doc: NewPublication): Pick<Publication, "search"> {
    return { search: PublicationRepository.searchOf(doc) };
  }

  /**
   * `title`, `collection` e `number`: para ordenar (ver o schema). `terms`:
   * as palavras, sem repetição, do título, do nome e do número da Publisher
   * Collection, dos autores e das Series reunidas, mais o ISBN.
   */
  private static searchOf(doc: SearchSource): PublicationSearch {
    const texts = [
      doc.title,
      doc.publisherCollection?.name ?? "",
      doc.publisherCollection?.number ?? "",
      ...doc.authors,
      ...doc.contents.map((issue) => issue.series.title),
    ];
    const words = texts.flatMap((text) => TextUtils.toSearchWords(text));
    if (doc.isbn) words.push(...TextUtils.toSearchWords(doc.isbn));
    const name = doc.publisherCollection?.name ?? doc.title;
    const number = doc.publisherCollection?.number ?? "";
    let collectionNumber: number | null = null;
    if (RegexUtils.DIGITS.test(number)) collectionNumber = Number(number);
    return {
      title: TextUtils.toSearchWords(doc.title).join(" "),
      collection: TextUtils.toSearchWords(name).join(" "),
      number: collectionNumber,
      terms: [...new Set(words)],
    };
  }

  /**
   * As Publications desta fonte com os códigos-base informados, apagadas
   * incluídas: a importação não traz de volta o que alguém apagou.
   */
  async findByCodes(source: string, codes: string[]): Promise<Publication[]> {
    if (codes.length === 0) return [];
    return this.find(
      { "source.name": source, "source.code": { $in: codes } },
      { withDeleted: true },
    );
  }

  /**
   * Acrescenta a Variant ao fim de `variants` numa única escrita, só se a
   * Publication existe, não foi apagada e ainda não tem esse SKU (nem como
   * `source.sku`). Duas escritas ao mesmo tempo não a repetem. Devolve se
   * acrescentou.
   */
  async addVariant(id: ObjectId, variant: Variant): Promise<boolean> {
    const valid = validate(VariantSchema, variant);
    const result = await this.collection.updateOne(
      {
        _id: id,
        deletedAt: null,
        "source.sku": { $ne: valid.sku },
        "variants.sku": { $ne: valid.sku },
      },
      { $push: { variants: valid }, $set: { updatedAt: new Date() } },
    );
    return result.modifiedCount === 1;
  }

  /**
   * Grava a capa da Variant `sku` numa única escrita, só se a Publication
   * existe, não foi apagada e a Variant ainda está sem capa: uma Variant
   * acrescentada ao mesmo tempo não se perde. Devolve se gravou.
   */
  async setVariantCover(
    id: ObjectId,
    sku: string,
    coverUrl: string,
  ): Promise<boolean> {
    const valid = validate(VariantSchema, { sku, coverUrl });
    const result = await this.collection.updateOne(
      {
        _id: id,
        deletedAt: null,
        variants: { $elemMatch: { sku: valid.sku, coverUrl: null } },
      },
      {
        $set: { "variants.$.coverUrl": valid.coverUrl, updatedAt: new Date() },
      },
    );
    return result.modifiedCount === 1;
  }

  /**
   * Troca o produto que fornece os dados da Publication numa única escrita,
   * só se ela não foi apagada e ainda vem da variante `fromSku`: grava
   * `data`, põe a capa principal atual no começo de `variants` (sem o SKU
   * novo) e acrescenta `prices` ao histórico. Uma variante acrescentada ao
   * mesmo tempo não se perde. Devolve a Publication gravada, ou `null` se
   * ela já não vinha de `fromSku`.
   */
  async replaceSource(
    id: ObjectId,
    fromSku: string,
    data: SourceData,
    prices: PriceEntry[],
  ): Promise<Publication | null> {
    const valid = validate(SourceDataSchema, data);
    const newPrices = validate(z.array(PriceEntrySchema), prices);
    const withSearch = {
      ...valid,
      search: PublicationRepository.searchOf(valid),
    };
    // `$literal`: um valor começado por `$` não vira referência a campo
    const fields = Object.fromEntries(
      Object.entries(withSearch).map(([key, value]) => [
        key,
        { $literal: value },
      ]),
    );
    const result = await this.collection.findOneAndUpdate(
      {
        _id: id,
        deletedAt: null,
        "source.kind": "variant",
        "source.sku": fromSku,
      },
      [
        {
          // as expressões leem o documento de antes desta etapa
          $set: {
            ...fields,
            variants: {
              $concatArrays: [
                [{ sku: "$source.sku", coverUrl: "$coverUrl" }],
                {
                  $filter: {
                    input: "$variants",
                    cond: { $ne: ["$$this.sku", valid.source.sku] },
                  },
                },
              ],
            },
            prices: { $concatArrays: ["$prices", { $literal: newPrices }] },
            updatedAt: { $literal: new Date() },
          },
        },
      ],
      { returnDocument: "after" },
    );
    return result as Publication | null;
  }
}
