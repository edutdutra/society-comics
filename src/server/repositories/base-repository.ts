import {
  type Collection,
  type Db,
  type Document,
  type Filter,
  type FindOptions,
  MongoServerError,
  ObjectId,
  type OptionalUnlessRequiredId,
} from "mongodb";
import type { z } from "zod";
import { ConflictError, NotFoundError, validate } from "@/server/errors";
import type { BaseDocument } from "@/server/schemas/models/base-document";

/** Campos que o repositório preenche sozinho. */
type ManagedField = keyof BaseDocument;

/** Código do Mongo para violação de índice único. */
const DUPLICATE_KEY = 11000;

/** Quantas vezes o `update` relê e tenta de novo antes de desistir. */
const MAX_UPDATE_ATTEMPTS = 5;

/**
 * O que quem chama entrega para criar um documento: tudo, menos os campos
 * que o repositório preenche (os de controle e os derivados `D`).
 */
export type NewDocument<
  T extends BaseDocument,
  D extends keyof T = never,
> = Omit<T, ManagedField | D>;

/** O que quem chama pode alterar num documento. */
export type DocumentChanges<
  T extends BaseDocument,
  D extends keyof T = never,
> = Partial<NewDocument<T, D>>;

/**
 * As mudanças de um `update`: fixas, ou calculadas a partir do documento
 * atual, de novo a cada tentativa.
 */
export type ChangesOf<T extends BaseDocument, D extends keyof T = never> =
  | DocumentChanges<T, D>
  | ((current: T) => DocumentChanges<T, D> | Promise<DocumentChanges<T, D>>);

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
 *
 * Campos derivados (`D`) são calculados por `derive` a partir do próprio
 * documento, a cada criação e alteração; quem chama nunca os informa.
 */
export abstract class BaseRepository<
  T extends BaseDocument,
  D extends keyof T = never,
> {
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

  /** Os campos derivados do documento. Sem campos derivados, nada. */
  protected derive(_doc: NewDocument<T, D>): Pick<T, D> {
    return {} as Pick<T, D>;
  }

  async create(doc: NewDocument<T, D>): Promise<T> {
    const valid = this.toNewDocument(doc, new Date());
    await this.collection.insertOne(valid as OptionalUnlessRequiredId<T>);
    return valid;
  }

  async createMany(docs: NewDocument<T, D>[]): Promise<T[]> {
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

  /** Os valores distintos do campo nos documentos não apagados que passam no filtro, em ordem nenhuma. */
  async distinct(
    field: string,
    filter: Filter<T> = {},
    { withDeleted = false }: ReadOptions = {},
  ): Promise<unknown[]> {
    return this.collection.distinct(
      field,
      withDeleted ? filter : this.notDeleted(filter),
    );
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
   * Roda o pipeline de agregação sobre os documentos não apagados (salvo
   * com `withDeleted`). O resultado tem a forma que o pipeline der.
   */
  async aggregate<R extends Document = Document>(
    pipeline: Document[],
    { withDeleted = false }: ReadOptions = {},
  ): Promise<R[]> {
    const stages = withDeleted
      ? pipeline
      : [{ $match: { deletedAt: null } }, ...pipeline];
    return this.collection.aggregate<R>(stages).toArray();
  }

  /**
   * Aplica `changes` ao documento. Valida o documento resultante, mas grava
   * só os campos alterados (e `updatedAt` e os derivados, recalculados),
   * para não desfazer o que outra escrita mudou nos demais. Lança
   * `NotFoundError` se o id não existe ou foi apagado.
   *
   * Os derivados dependem do documento inteiro: se outra escrita o mudou
   * entre a leitura e a gravação, eles sairiam do passo. Por isso, quando há
   * derivados, só grava se `updatedAt` ainda é o lido; senão relê e tenta de
   * novo, até `MAX_UPDATE_ATTEMPTS` vezes, e então lança `ConflictError`.
   * Quando as mudanças dependem do documento (só completar o que ainda
   * falta, por exemplo), passe uma função: ela recebe o documento relido a
   * cada tentativa.
   */
  async update(id: ObjectId, changes: ChangesOf<T, D>): Promise<T> {
    for (let attempt = 1; attempt <= MAX_UPDATE_ATTEMPTS; attempt++) {
      const result = await this.tryUpdate(id, changes);
      if (result) return result;
    }
    throw new ConflictError(
      "record_conflict",
      `${this.collection.collectionName} ${id} kept changing during the update`,
      { context: { id: id.toHexString(), attempts: MAX_UPDATE_ATTEMPTS } },
    );
  }

  /** Uma tentativa de `update`: `null` se outra escrita chegou antes. */
  private async tryUpdate(
    id: ObjectId,
    changesOf: ChangesOf<T, D>,
  ): Promise<T | null> {
    const current = await this.findById(id);
    if (!current) throw this.notFound(id);
    let changes = changesOf as DocumentChanges<T, D>;
    if (typeof changesOf === "function") changes = await changesOf(current);

    const merged = { ...current, ...changes };
    const derived = this.derive(merged);
    const next = validate(this.schema, {
      ...merged,
      ...derived,
      _id: id,
      updatedAt: BaseRepository.nextUpdatedAt(current.updatedAt),
    });
    const changedKeys = [
      ...Object.keys(changes),
      ...Object.keys(derived),
      "updatedAt",
    ];
    const changed = Object.fromEntries(
      changedKeys.map((key) => [key, next[key as keyof T]]),
    );
    const filter: Record<string, unknown> = { _id: id };
    const guarded = Object.keys(derived).length > 0;
    if (guarded) filter.updatedAt = current.updatedAt;

    const result = await this.collection.findOneAndUpdate(
      this.notDeleted(filter as Filter<T>),
      { $set: changed as Partial<T> },
      { returnDocument: "after" },
    );
    if (result) return result as T;
    if (guarded) return null;
    throw this.notFound(id);
  }

  /**
   * O `updatedAt` da próxima gravação, sempre depois do atual: duas escritas
   * no mesmo milissegundo não podem deixar o mesmo valor, ou a checagem do
   * `update` não veria a segunda.
   */
  private static nextUpdatedAt(current: Date): Date {
    return new Date(Math.max(Date.now(), current.getTime() + 1));
  }

  /** Devolve o documento que casa com `filter`; se não houver, cria `doc`. */
  async upsert(filter: Filter<T>, doc: NewDocument<T, D>): Promise<T> {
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

  /**
   * Desfaz o soft delete, aplicando `changes` junto. Lança `NotFoundError`
   * se o documento não existe ou não está apagado.
   */
  async restore(id: ObjectId, changes: DocumentChanges<T, D> = {}): Promise<T> {
    const current = await this.findById(id, { withDeleted: true });
    if (!current || current.deletedAt === null) throw this.notFound(id);
    const now = new Date();
    const merged = { ...current, ...changes };
    const derived = this.derive(merged);
    const next = validate(this.schema, {
      ...merged,
      ...derived,
      deletedAt: null,
      updatedAt: now,
    });
    const changedKeys = [...Object.keys(changes), ...Object.keys(derived)];
    const changed = Object.fromEntries(
      changedKeys.map((key) => [key, next[key as keyof T]]),
    );
    const result = await this.collection.findOneAndUpdate(
      { _id: id, deletedAt: { $ne: null } } as Filter<T>,
      { $set: { ...changed, deletedAt: null, updatedAt: now } as Partial<T> },
      { returnDocument: "after" },
    );
    if (!result) throw this.notFound(id);
    return result as T;
  }

  /** Se o erro é a violação de um índice único. */
  protected static isDuplicateKey(error: unknown): boolean {
    return error instanceof MongoServerError && error.code === DUPLICATE_KEY;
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

  private toNewDocument(doc: NewDocument<T, D>, now: Date): T {
    return validate(this.schema, {
      ...doc,
      ...this.derive(doc),
      _id: new ObjectId(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }
}
