import { describe, expect, it } from "vitest";
import { describeMongoTarget, explainMongoError } from "./diagnostics";

describe("describeMongoTarget", () => {
  it("mostra só o host, sem credenciais", () => {
    expect(
      describeMongoTarget(
        "mongodb+srv://user:s3cr3t@cluster0.abc.mongodb.net/?retryWrites=true",
      ),
    ).toBe("cluster0.abc.mongodb.net");
  });

  it("funciona sem credenciais e com vários hosts", () => {
    expect(describeMongoTarget("mongodb://h1:27017,h2:27017/db")).toBe(
      "h1:27017,h2:27017",
    );
  });
});

describe("explainMongoError", () => {
  it("nunca devolve a senha na mensagem", () => {
    const { message } = explainMongoError(
      new Error("cannot reach mongodb+srv://user:s3cr3t@host/"),
    );
    expect(message).not.toContain("s3cr3t");
  });

  it("aponta o Network Access do Atlas no erro de TLS alert 80", () => {
    const { hint } = explainMongoError(
      new Error(
        "SSL routines:ssl3_read_bytes:tlsv1 alert internal error ... SSL alert number 80",
      ),
    );
    expect(hint).toMatch(/Network Access/);
  });

  it("aponta usuário/senha em erro de autenticação", () => {
    expect(
      explainMongoError(new Error("bad auth : Authentication failed.")).hint,
    ).toMatch(/usuário ou senha/);
  });

  it("não inventa dica para erro desconhecido", () => {
    expect(explainMongoError(new Error("algo estranho")).hint).toBeUndefined();
  });
});
