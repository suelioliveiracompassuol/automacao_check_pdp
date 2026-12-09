import { test, expect } from "@playwright/test";
import { assertNoFailures, runEachOperation, selectOperations } from "../operationRuns.js";

const ALL = ["natura-BR", "avon-BR"];
const base = { all: ALL, listVar: "CATALOG_OPERATIONS", localFileVar: "CATALOG_FILE" };

test.describe("Operações do catálogo e do feed do Google", () => {
  test("sem lista roda todas; com lista, só as escolhidas", () => {
    expect(selectOperations({ ...base, list: undefined, localFile: undefined })).toEqual(ALL);
    expect(selectOperations({ ...base, list: " avon-BR ", localFile: undefined })).toEqual(["avon-BR"]);
  });

  test("arquivo local exige exatamente uma operação (senão vira o arquivo de todas)", () => {
    expect(() => selectOperations({ ...base, list: undefined, localFile: "natura.psv" })).toThrow(
      /CATALOG_FILE .* CATALOG_OPERATIONS/,
    );
    expect(() => selectOperations({ ...base, list: "natura-BR,avon-BR", localFile: "natura.psv" })).toThrow();
    expect(selectOperations({ ...base, list: "natura-BR", localFile: "natura.psv" })).toEqual(["natura-BR"]);
  });

  test("uma operação que falha não impede as seguintes; a rodada termina com erro", async () => {
    const ran: string[] = [];
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      const failed = await runEachOperation(["natura-BR", "avon-BR", "outra"], async (op) => {
        if (op === "avon-BR") {
          throw new Error("arquivo não encontrado no WebDAV");
        }
        ran.push(op);
      });
      expect(ran).toEqual(["natura-BR", "outra"]);
      expect(failed).toEqual(["avon-BR"]);
      expect(errors).toHaveLength(1);
      expect(() => assertNoFailures(failed, 3)).toThrow("1 de 3 operação(ões) falharam: avon-BR");
      expect(() => assertNoFailures([], 3)).not.toThrow();
    } finally {
      console.error = original;
    }
  });
});
