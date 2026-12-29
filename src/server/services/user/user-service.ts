import type { ObjectId } from "mongodb";
import type { UserRepository } from "@/server/repositories/user-repository";

export type UserDeps = {
  users: UserRepository;
};

/** Os Users do app. Até existir login, só o dono (ver GLOSSARY.md). */
export class UserService {
  constructor(private readonly deps: UserDeps) {}

  /** O id do dono do app, criado na primeira vez. */
  async ownerId(): Promise<ObjectId> {
    return (await this.deps.users.owner())._id;
  }
}
