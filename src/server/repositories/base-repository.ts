import {
  type Collection,
  type Db,
  type Filter,
  type FindOptions,
  ObjectId,
  type OptionalUnlessRequiredId,
  type WithoutId,
} from "mongodb";
import type { z } from "zod";
import { NotFoundError, validate } from "@/server/errors";

/**
 * CRUD genérico sobre uma coleção do Mongo. Cada entidade tem um
 * repositório que herda daqui, troca os tipos e acrescenta as consultas
 * próprias. Valida com Zod só na escrita: o que sai do banco já entrou
 * validado. Não tem regra de negócio (isso fica nos services).
 */
export abstract class BaseRepository<T extends { _id: ObjectId }> {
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

  async create(doc: WithoutId<T>): Promise<T> {
    const valid = this.withNewId(doc);
    await this.collection.insertOne(valid as OptionalUnlessRequiredId<T>);
    return valid;
  }

  async createMany(docs: WithoutId<T>[]): Promise<T[]> {
    if (docs.length === 0) return [];
    const valid = docs.map((doc) => this.withNewId(doc));
    await this.collection.insertMany(valid as OptionalUnlessRequiredId<T>[]);
    return valid;
  }

  async findById(id: ObjectId): Promise<T | null> {
    return this.findOne({ _id: id } as Filter<T>);
  }

  async findOne(filter: Filter<T>): Promise<T | null> {
    return (await this.collection.findOne(filter)) as T | null;
  }

  async find(filter: Filter<T>, options?: FindOptions): Promise<T[]> {
    return (await this.collection.find(filter, options).toArray()) as T[];
  }

  /**
   * Aplica `changes` ao documento. Valida o documento resultante, mas grava
   * só os campos alterados, para não desfazer o que outra escrita mudou nos
   * demais. Lança `NotFoundError` se o id não existe.
   */
  async update(id: ObjectId, changes: Partial<WithoutId<T>>): Promise<T> {
    const current = await this.findById(id);
    if (!current) throw this.notFound(id);

    const next = validate(this.schema, { ...current, ...changes, _id: id });
    const changed = Object.fromEntries(
      Object.keys(changes).map((key) => [key, next[key as keyof T]]),
    );
    const result = await this.collection.findOneAndUpdate(
      { _id: id } as Filter<T>,
      { $set: changed as Partial<T> },
      { returnDocument: "after" },
    );
    if (!result) throw this.notFound(id);
    return result as T;
  }

  /** Devolve o documento que casa com `filter`; se não houver, cria `doc`. */
  async upsert(filter: Filter<T>, doc: WithoutId<T>): Promise<T> {
    const valid = this.withNewId(doc);
    const result = await this.collection.findOneAndUpdate(
      filter,
      { $setOnInsert: valid as Partial<T> },
      { upsert: true, returnDocument: "after" },
    );
    return result as T;
  }

  private notFound(id: ObjectId): NotFoundError {
    const collection = this.collection.collectionName;
    return new NotFoundError(
      "record_not_found",
      `${collection} ${id} not found`,
      {
        context: { collection, id },
      },
    );
  }

  private withNewId(doc: WithoutId<T>): T {
    return validate(this.schema, { ...doc, _id: new ObjectId() });
  }
}
