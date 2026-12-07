/**
 * Unit tests for the profile-question fields of the catalog (profileCoverage.ts). The values
 * are the ones the natura-BR export actually sends (reports/catalog, 2026-12-07).
 */

import { test, expect } from "@playwright/test";
import type { CatalogRow } from "../catalog/parseCatalog.js";
import { buildProfileCoverage } from "../catalog/profileCoverage.js";

let seq = 0;
function row(overrides: CatalogRow): CatalogRow {
  seq++;
  return { SkuID: `NATBRA-${seq}`, OnlineAvailability: "true", CategoryID: "cabelos", ...overrides };
}
const question = (rows: CatalogRow[], key: string) => {
  const q = buildProfileCoverage(rows).questions.find((x) => x.key === key);
  if (!q) {
    throw new Error(`pergunta ${key} não existe`);
  }
  return q;
};

test.describe("Catálogo: campos das perguntas de perfil", () => {
  test("conta os valores preenchidos e os vazios só nos produtos de cabelo disponíveis", () => {
    const q = question(
      [
        row({ "Hair Type": "cacheados e crespos" }),
        row({ "Hair Type": "cacheados e crespos" }),
        row({ "Hair Type": "todos os tipos de cabelos" }),
        row({ "Hair Type": "  " }),
        row({}),
        row({ "Hair Type": "lisos", OnlineAvailability: "false" }),
        row({ "Hair Type": "lisos", CategoryID: "corpo-e-banho" }),
      ],
      "hairType",
    );
    expect(q.universe).toBe(5);
    expect(q.fields).toEqual([
      {
        column: "Hair Type",
        filled: 3,
        empty: 2,
        values: [
          { value: "cacheados e crespos", count: 2 },
          { value: "todos os tipos de cabelos", count: 1 },
        ],
      },
    ]);
  });

  test("pergunta com mais de um campo sugerido traz uma contagem por campo", () => {
    const q = question(
      [
        row({ CategoryID: "rosto", "Skin Type": "todos os tipos de pele", Hypoallergenic: "false" }),
        row({ CategoryID: "rosto", "Skin Type": "mista a oleosa" }),
      ],
      "faceSensitiveSkin",
    );
    expect(q.fields.map((f) => [f.column, f.filled, f.empty])).toEqual([
      ["Skin Type", 2, 0],
      ["Hypoallergenic", 1, 1],
    ]);
  });

  test("tom de pele só vale para maquiagem de rosto, que vem como ProductType rosto-produtos", () => {
    const q = question(
      [
        row({ CategoryID: "maquiagem", ProductType: "rosto-produtos", Tone: "light" }),
        row({ CategoryID: "maquiagem", ProductType: "maquiagem-rosto" }),
        row({ CategoryID: "maquiagem", ProductType: "maquiagem-boca" }),
        row({ CategoryID: "rosto", ProductType: "rosto-produtos" }),
      ],
      "makeupSkinTone",
    );
    expect(q.universe).toBe(2);
    expect(q.fields[0]).toMatchObject({ column: "Tone", filled: 1, empty: 1 });
  });

  test("todas as perguntas dos três blocos estão presentes", () => {
    const keys = buildProfileCoverage([]).questions.map((q) => `${q.block}:${q.label}`);
    expect(keys).toEqual([
      "Cabelos:tipo de cabelo",
      "Cabelos:química",
      "Maquiagem:tom de pele",
      "Maquiagem:pele sensível",
      "Maquiagem:faixa etária",
      "Rosto:pele do rosto",
      "Rosto:pele sensível",
      "Rosto:faixa etária",
    ]);
  });
});
