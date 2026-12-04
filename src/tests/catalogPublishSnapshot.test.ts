/**
 * Unit tests for the catalog snapshot published to Firestore (split into chunks) — no network.
 */

import { test, expect } from "@playwright/test";
import {
  assembleSnapshot,
  chunkProducts,
  MAX_CHUNK_BYTES,
  planSnapshotWrite,
  toPublishedSnapshot,
} from "../catalog/publishSnapshot.js";
import type { CatalogProduct, CatalogSnapshot } from "../catalog/types.js";

const AT = "2026-12-04T08:00:00.000Z";

function product(i: number): CatalogProduct {
  return {
    sku: `NATBRA-${i}`,
    productId: `NATBRA-${i}`,
    name: `Produto ${i} ${"x".repeat(200)}`,
    slug: `produto-${i}`,
    url: `https://www.natura.com.br/p/produto-${i}/NATBRA-${i}`,
    image: i % 2 ? `https://img/${i}.jpg` : undefined,
    isVariant: false,
    isBundle: false,
    available: true,
    stock: 100 + i,
    regularPrice: 10,
    salePrice: 9,
    rating: null,
    firstSeenAt: AT,
  };
}

function snapshot(count: number): CatalogSnapshot {
  return {
    operation: "natura-BR",
    fetchedAt: AT,
    baselineAt: "2026-10-30T10:00:00.000Z",
    source: { file: "/Impex/mccfeeds/NatBrazil/catalog_export_retrofit.psv", lastModified: undefined, rows: count },
    products: Array.from({ length: count }, (_, i) => product(i)),
  };
}

test.describe("Catálogo publicado no Firestore", () => {
  test("sai sem estoque e só com o nome do arquivo, sem o caminho interno", () => {
    const published = toPublishedSnapshot(snapshot(2));
    expect(published.source.file).toBe("catalog_export_retrofit.psv");
    expect(JSON.stringify(published)).not.toContain('"stock"');
    expect(JSON.stringify(published)).not.toContain("Impex");
  });

  test("divide em partes abaixo do limite, na ordem, sem perder produto", () => {
    const products = snapshot(50).products;
    const chunks = chunkProducts(products, 2_000);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(Buffer.byteLength(JSON.stringify(chunk))).toBeLessThanOrEqual(2_000);
    }
    expect(chunks.flat().map((p) => p.sku)).toEqual(products.map((p) => p.sku));
    expect(chunkProducts([])).toEqual([]);
  });

  test("o tamanho real do catálogo BR cabe em partes de 800 KB", () => {
    const plan = planSnapshotWrite(snapshot(4_000), 0);
    expect(plan.chunks.length).toBeGreaterThan(1);
    for (const chunk of plan.chunks) {
      expect(Buffer.byteLength(JSON.stringify(chunk))).toBeLessThan(MAX_CHUNK_BYTES + 1_000);
    }
  });

  test("plano de escrita: metadados, partes com a data da rodada, sem undefined, e apaga as partes que sobraram", () => {
    const plan = planSnapshotWrite(snapshot(10), 5);
    expect(plan.meta).toMatchObject({ productCount: 10, chunkCount: 1, fetchedAt: AT });
    expect("products" in plan.meta).toBe(false);
    expect("lastModified" in plan.meta.source).toBe(false);
    expect(plan.chunks[0]).toMatchObject({ index: 0, fetchedAt: AT });
    expect("image" in plan.chunks[0].products[0]).toBe(false);
    expect(plan.staleChunkIndexes).toEqual([1, 2, 3, 4]);
    expect(planSnapshotWrite(snapshot(10), 1).staleChunkIndexes).toEqual([]);
  });

  test("remonta o snapshot a partir das partes, em qualquer ordem", () => {
    const plan = planSnapshotWrite(snapshot(40), 0);
    const { meta } = { meta: { ...plan.meta, chunkCount: 2 } };
    const half = plan.chunks[0].products.length / 2;
    const chunks = [
      { index: 1, fetchedAt: AT, products: plan.chunks[0].products.slice(half) },
      { index: 0, fetchedAt: AT, products: plan.chunks[0].products.slice(0, half) },
    ];
    const rebuilt = assembleSnapshot(meta, chunks);
    expect(rebuilt.products.map((p) => p.sku)).toEqual(plan.chunks[0].products.map((p) => p.sku));
    expect(rebuilt.baselineAt).toBe("2026-10-30T10:00:00.000Z");
    expect("chunkCount" in rebuilt).toBe(false);
  });

  test("recusa partes faltando ou de outra rodada, em vez de devolver um catálogo pela metade", () => {
    const plan = planSnapshotWrite(snapshot(4_000), 0);
    const [first, ...rest] = plan.chunks;
    expect(() => assembleSnapshot(plan.meta, rest)).toThrow(/incompleto/);
    expect(() =>
      assembleSnapshot(plan.meta, [{ ...first, fetchedAt: "2026-12-03T08:00:00.000Z" }, ...rest]),
    ).toThrow(/rodadas diferentes/);
    expect(() => assembleSnapshot({ ...plan.meta, productCount: 1 }, plan.chunks)).toThrow(/esperado 1/);
    // Partes antigas além do chunkCount (de uma rodada maior) são ignoradas.
    const stale = { index: plan.chunks.length, fetchedAt: "2026-12-03T08:00:00.000Z", products: [] };
    expect(assembleSnapshot(plan.meta, [...plan.chunks, stale]).products).toHaveLength(4_000);
  });

  test("metadados levam só os campos desta rodada (sobrescrevem os anteriores por inteiro)", () => {
    const withDate = { ...snapshot(3), source: { file: "/a/b.psv", lastModified: "2026-12-04T07:00:00.000Z", rows: 3 } };
    expect(Object.keys(planSnapshotWrite(withDate, 0).meta).sort()).toEqual(
      ["baselineAt", "chunkCount", "fetchedAt", "operation", "productCount", "source"].sort(),
    );
    expect(planSnapshotWrite(withDate, 0).meta.source).toEqual({
      file: "b.psv",
      lastModified: "2026-12-04T07:00:00.000Z",
      rows: 3,
    });
    // Rodada seguinte sem Last-Modified: o campo some, não herda o valor anterior.
    expect(planSnapshotWrite(snapshot(3), 0).meta.source).toEqual({ file: "catalog_export_retrofit.psv", rows: 3 });
  });
});
