import type { Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { startTestMongo } from "@/server/db/test-db";
import { NotFoundError } from "@/server/errors";
import { BaseRepository } from "@/server/repositories/base-repository";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";

/** Entidade mínima, só para exercitar o que o BaseRepository faz por todas. */
const ThingSchema = BaseDocumentSchema.extend({ name: z.string().min(1) });
type Thing = z.infer<typeof ThingSchema>;

class ThingRepository extends BaseRepository<Thing> {
  constructor(db: Db) {
    super(db, "things", ThingSchema);
  }

  async ensureIndexes() {}
}

/** Entidade com um campo derivado, para exercitar a escrita protegida do `update`. */
const LabelSchema = BaseDocumentSchema.extend({
  name: z.string().min(1),
  tags: z.array(z.string()),
  /** Derivado: o nome em maiúsculas. */
  upper: z.string(),
});
type Label = z.infer<typeof LabelSchema>;

class LabelRepository extends BaseRepository<Label, "upper"> {
  constructor(db: Db) {
    super(db, "labels", LabelSchema);
  }

  async ensureIndexes() {}

  protected override derive(doc: { name: string }) {
    return { upper: doc.name.toUpperCase() };
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let things: ThingRepository;

beforeAll(async () => {
  mongo = await startTestMongo();
  db = mongo.db;
});

afterAll(async () => {
  await mongo.stop();
});

beforeEach(async () => {
  await db.dropDatabase();
  things = new ThingRepository(db);
});

describe("BaseRepository", () => {
  it("preenche createdAt e updatedAt na criação e só avança updatedAt numa alteração", async () => {
    const created = await things.create({ name: "a" });
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toEqual(created.createdAt);
    expect(created.deletedAt).toBeNull();

    await tick();
    const updated = await things.update(created._id, {
      name: "alterado",
    });

    expect(updated.name).toBe("alterado");
    expect(updated.createdAt).toEqual(created.createdAt);
    expect(updated.updatedAt.getTime()).toBeGreaterThan(
      created.updatedAt.getTime(),
    );
  });

  it("esconde das leituras e das alterações um documento apagado", async () => {
    const kept = await things.create({ name: "a" });
    const deleted = await things.create({ name: "b" });

    await tick();
    const result = await things.softDelete(deleted._id);
    expect(result.deletedAt).toBeInstanceOf(Date);
    expect(result.updatedAt).toEqual(result.deletedAt);

    expect(await things.findById(deleted._id)).toBeNull();
    expect(await things.find({})).toEqual([kept]);
    await expect(
      things.update(deleted._id, { name: "outro" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(things.softDelete(deleted._id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("devolve os apagados quando a leitura pede withDeleted", async () => {
    const kept = await things.create({ name: "a" });
    const deleted = await things.softDelete(
      (await things.create({ name: "b" }))._id,
    );

    expect(await things.findById(deleted._id, { withDeleted: true })).toEqual(
      deleted,
    );
    expect(
      await things.find({}, { withDeleted: true, sort: { _id: 1 } }),
    ).toEqual([kept, deleted]);
  });

  it("upsert cria com os campos de controle e, na segunda vez, devolve o mesmo documento", async () => {
    const filter = { name: "a" };
    const first = await things.upsert(filter, { name: "a" });
    const second = await things.upsert(filter, { name: "a" });

    expect(first.createdAt).toBeInstanceOf(Date);
    expect(first.deletedAt).toBeNull();
    expect(second).toEqual(first);
  });

  it("update com uma função calcula as mudanças do documento atual, de novo a cada tentativa", async () => {
    const labels = new LabelRepository(db);
    const created = await labels.create({ name: "a", tags: [] });
    const seen: string[][] = [];

    const updated = await labels.update(created._id, async (current) => {
      seen.push(current.tags);
      if (seen.length === 1) {
        // outra escrita chega entre a leitura e a gravação
        await db
          .collection("labels")
          .updateOne(
            { _id: created._id },
            { $set: { tags: ["outra"], updatedAt: new Date() } },
          );
      }
      return { tags: [...current.tags, "nova"] };
    });

    expect(seen).toEqual([[], ["outra"]]);
    expect(updated.tags).toEqual(["outra", "nova"]);
  });
});
