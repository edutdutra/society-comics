import {
  type Collection,
  type Db,
  type Filter,
  type FindOptions,
  ObjectId,
  type OptionalUnlessRequiredId,
} from "mongodb";
import type { z } from "zod";
import { NotFoundError, validate } from "@/server/errors";
import type { BaseDocument } from "@/server/schemas/models/base-document";

/** Campos que o repositório preenche sozinho. */
type ManagedField = keyof BaseDocument;

/** O que quem chama entrega para criar um documento. */
export type NewDocument<T extends BaseDocument> = Omit<T, ManagedField>;

/** O que quem chama pode alterar num documento. */
export type DocumentChanges<T extends BaseDocument> = Partial<NewDocument<T>>;

export type ReadOptions = {
  /** Inclui os documentos apagados. Por padrão as leituras os ignoram. */
  withDeleted?: boolean;
};

/**
 * CRUD genérico sobre uma coleção do Mongo. Cada entidade tem um
 * repositório que herda daqui, troca os tipos e acrescenta as consultas
 * próprias. Valida com Zod só na escrita: o que sai do banco já entrou
 * validado. Não tem regra de negócio (isso fica nos services).
 *
 * Preenche `createdAt` e `updatedAt` em toda criação e alteração. Apagar é
 * soft delete: `softDelete` preenche `deletedAt`, e as leituras e
 * alterações daqui ignoram os documentos apagados. Uma leitura que precise
 * deles passa `{ withDeleted: true }`.
 */
export abstract class BaseRepository<T extends BaseDocument> {
  protected readonly collection: Collection<T>;

  constructor(
    db: Db,
    collectionName: string,
    protected readonly schema: z.ZodType<T>,
  ) {
    this.collection = db.collection<T>(collectionName);
  }

  /** Cria os índices da coleção. Idempotente. */
  abstract ensureIndexes(): Promise<void>;

  async create(doc: NewDocument<T>): Promise<T> {
    const valid = this.toNewDocument(doc, new Date());
    await this.collection.insertOne(valid as OptionalUnlessRequiredId<T>);
    return valid;
  }

  async createMany(docs: NewDocument<T>[]): Promise<T[]> {
    if (docs.length === 0) return [];
    const now = new Date();
    const valid = docs.map((doc) => this.toNewDocument(doc, now));
    await this.collection.insertMany(valid as OptionalUnlessRequiredId<T>[]);
    return valid;
  }

  async findById(id: ObjectId, options: ReadOptions = {}): Promise<T | null> {
    return this.findOne({ _id: id } as Filter<T>, options);
  }

  async findOne(
    filter: Filter<T>,
    { withDeleted = false }: ReadOptions = {},
  ): Promise<T | null> {
    return (await this.collection.findOne(
      withDeleted ? filter : this.notDeleted(filter),
    )) as T | null;
  }

  async find(
    filter: Filter<T>,
    { withDeleted = false, ...options }: FindOptions & ReadOptions = {},
  ): Promise<T[]> {
    return (await this.collection
      .find(withDeleted ? filter : this.notDeleted(filter), options)
      .toArray()) as T[];
  }

  async count(
    filter: Filter<T>,
    { withDeleted = false }: ReadOptions = {},
  ): Promise<number> {
    return this.collection.countDocuments(
      withDeleted ? filter : this.notDeleted(filter),
    );
  }

  /**
   * Aplica `changes` ao documento. Valida o documento resultante, mas grava
   * só os campos alterados (e `updatedAt`), para não desfazer o que outra
   * escrita mudou nos demais. Lança `NotFoundError` se o id não existe ou
   * foi apagado.
   */
  async update(id: ObjectId, changes: DocumentChanges<T>): Promise<T> {
    const current = await this.findById(id);
    if (!current) throw this.notFound(id);

    const next = validate(this.schema, {
      ...current,
      ...changes,
      _id: id,
      updatedAt: new Date(),
    });
    const changed = Object.fromEntries(
      [...Object.keys(changes), "updatedAt"].map((key) => [
        key,
        next[key as keyof T],
      ]),
    );
    const result = await this.collection.findOneAndUpdate(
      this.notDeleted({ _id: id } as Filter<T>),
      { $set: changed as Partial<T> },
      { returnDocument: "after" },
    );
    if (!result) throw this.notFound(id);
    return result as T;
  }

  /** Devolve o documento que casa com `filter`; se não houver, cria `doc`. */
  async upsert(filter: Filter<T>, doc: NewDocument<T>): Promise<T> {
    const valid = this.toNewDocument(doc, new Date());
    const result = await this.collection.findOneAndUpdate(
      this.notDeleted(filter),
      { $setOnInsert: valid as Partial<T> },
      { upsert: true, returnDocument: "after" },
    );
    return result as T;
  }

  /** Marca o documento como apagado. Lança `NotFoundError` se ele não existe ou já foi apagado. */
  async softDelete(id: ObjectId): Promise<T> {
    const now = new Date();
    const result = await this.collection.findOneAndUpdate(
      this.notDeleted({ _id: id } as Filter<T>),
      { $set: { deletedAt: now, updatedAt: now } as Partial<T> },
      { returnDocument: "after" },
    );
    if (!result) throw this.notFound(id);
    return result as T;
  }

  private notDeleted(filter: Filter<T>): Filter<T> {
    return { ...filter, deletedAt: null } as Filter<T>;
  }

  private notFound(id: ObjectId): NotFoundError {
    const collection = this.collection.collectionName;
    return new NotFoundError(
      "record_not_found",
      `${collection} ${id} not found`,
      { context: { collection, id } },
    );
  }

  private toNewDocument(doc: NewDocument<T>, now: Date): T {
    return validate(this.schema, {
      ...doc,
      _id: new ObjectId(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }
}
