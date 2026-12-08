/**
 * Unit tests for the Google feed analysis published to Firestore (items split into chunks when
 * the report doesn't fit in a document) — no network.
 */

import { test, expect } from "@playwright/test";
import {
  chunkItems,
  MAX_CHUNK_BYTES,
  MAX_DOC_BYTES,
  planMerchantFeedWrite,
} from "../merchantFeed/publish.js";
import type { FeedItemSummary, MerchantFeedReport } from "../merchantFeed/types.js";

const AT = "2026-12-08T08:30:00.000Z";

function report(itemCount: number, titleLength = 100): MerchantFeedReport {
  const items: Record<string, FeedItemSummary> = {};
  for (let i = 0; i < itemCount; i++) {
    items[`NATBRA-${i}`] = { title: `Produto ${i} ${"x".repeat(titleLength)}`, inStock: i % 3 !== 0 };
  }
  return {
    operation: "natura-BR",
    fetchedAt: AT,
    source: { file: "googleMerchantCenter.xml", bytes: 1, lastModified: undefined },
    storeLink: "https://www.natura.com.br",
    totalItems: itemCount,
    inStock: itemCount,
    fields: [],
    rules: [
      {
        key: "missingGtin",
        label: "Sem GTIN",
        description: "",
        severity: "warning",
        fields: ["g:gtin"],
        ids: Object.keys(items),
      },
    ],
    items,
  };
}

test.describe("Feed do Google publicado no Firestore", () => {
  test("análise que cabe num documento continua num documento só (e apaga partes de antes)", () => {
    const small = report(10);
    const plan = planMerchantFeedWrite(small, 2);
    expect(plan.chunks).toEqual([]);
    expect(plan.report.items).toEqual(small.items);
    expect(plan.report).not.toHaveProperty("itemChunks");
    // Firestore recusa undefined: o JSON tira.
    expect(plan.report.source).not.toHaveProperty("lastModified");
    // Uma rodada anterior dividida deixou 2 partes: saem no mesmo batch.
    expect(plan.staleChunkIndexes).toEqual([0, 1]);
  });

  test("análise grande vai com os itens em partes, na ordem, todas da mesma rodada", () => {
    const big = report(9000);
    expect(JSON.stringify(big).length).toBeGreaterThan(MAX_DOC_BYTES);
    const plan = planMerchantFeedWrite(big, 5);
    expect(plan.report.items).toEqual({});
    expect(plan.report.itemCount).toBe(9000);
    expect(plan.report.itemChunks).toBe(plan.chunks.length);
    expect(plan.chunks.length).toBeGreaterThan(1);
    expect(plan.report.rules[0].ids).toHaveLength(9000);
    expect(JSON.stringify(plan.report).length).toBeLessThanOrEqual(MAX_DOC_BYTES);
    for (const [i, chunk] of plan.chunks.entries()) {
      expect(chunk.index).toBe(i);
      expect(chunk.fetchedAt).toBe(AT);
      expect(Buffer.byteLength(JSON.stringify(chunk.items))).toBeLessThanOrEqual(MAX_CHUNK_BYTES);
    }
    const ids = plan.chunks.flatMap((c) => Object.keys(c.items));
    expect(ids).toEqual(Object.keys(big.items));
    // 5 partes antes, menos agora: as que sobram são apagadas.
    expect(plan.staleChunkIndexes).toEqual(
      Array.from({ length: Math.max(0, 5 - plan.chunks.length) }, (_, i) => plan.chunks.length + i),
    );
  });

  test("divide por tamanho, sem perder item", () => {
    const items = report(50).items;
    const chunks = chunkItems(items, 500);
    expect(chunks.length).toBeGreaterThan(1);
    expect(Object.assign({}, ...chunks)).toEqual(items);
    expect(chunkItems({})).toEqual([]);
  });

  test("regras grandes demais sem os itens ainda falham, com o tamanho na mensagem", () => {
    const huge = report(10);
    huge.rules[0].details = Object.fromEntries(
      Array.from({ length: 20000 }, (_, i) => [`NATBRA-${i}`, "x".repeat(50)]),
    );
    huge.items = report(9000).items;
    expect(() => planMerchantFeedWrite(huge, 0)).toThrow(/sem os itens, acima do limite/);
  });
});
