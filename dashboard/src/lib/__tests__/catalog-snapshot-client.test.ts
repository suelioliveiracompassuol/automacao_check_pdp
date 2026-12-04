import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeCatalogProduct } from '@/test/fixtures';

const fs = vi.hoisted(() => ({
  meta: null as Record<string, unknown> | null,
  chunks: [] as Record<string, unknown>[][],
  reads: 0,
}));
vi.mock('../firebase-client', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (...path: unknown[]) => path,
  collection: (...path: unknown[]) => path,
  getDoc: async () => {
    const meta = fs.meta;
    return { exists: () => meta !== null, data: () => meta };
  },
  getDocs: async () => {
    const chunks = fs.chunks[Math.min(fs.reads++, fs.chunks.length - 1)] ?? [];
    return { docs: chunks.map((c) => ({ data: () => c })) };
  },
}));

import {
  assembleCatalogSnapshot,
  InconsistentSnapshotError,
  readCatalogSnapshot,
} from '../catalog-snapshot-client';

const AT = '2026-12-04T08:00:00.000Z';
const meta = {
  operation: 'natura-BR',
  fetchedAt: AT,
  baselineAt: '2026-10-30T10:00:00.000Z',
  source: { file: 'catalog_export_retrofit.psv', rows: 3 },
  productCount: 3,
  chunkCount: 2,
};
const chunk0 = { index: 0, fetchedAt: AT, products: [makeCatalogProduct({ sku: 'NATBRA-1' })] };
const chunk1 = {
  index: 1,
  fetchedAt: AT,
  products: [makeCatalogProduct({ sku: 'NATBRA-2' }), makeCatalogProduct({ sku: 'NATBRA-3' })],
};

describe('assembleCatalogSnapshot', () => {
  it('junta as partes na ordem do índice', () => {
    const snapshot = assembleCatalogSnapshot(meta, [chunk1, chunk0]);
    expect(snapshot.products.map((p) => p.sku)).toEqual(['NATBRA-1', 'NATBRA-2', 'NATBRA-3']);
    expect(snapshot).not.toHaveProperty('chunkCount');
  });

  it('recusa parte faltando, de outra rodada ou com produtos a menos', () => {
    expect(() => assembleCatalogSnapshot(meta, [chunk0])).toThrow(InconsistentSnapshotError);
    expect(() =>
      assembleCatalogSnapshot(meta, [chunk0, { ...chunk1, fetchedAt: 'antes' }]),
    ).toThrow(/rodadas diferentes/);
    expect(() => assembleCatalogSnapshot({ ...meta, productCount: 9 }, [chunk0, chunk1])).toThrow(
      /esperado 9/,
    );
  });
});

describe('readCatalogSnapshot', () => {
  beforeEach(() => {
    fs.meta = meta;
    fs.chunks = [[chunk0, chunk1]];
    fs.reads = 0;
  });

  it('null quando ainda não há catálogo publicado', async () => {
    fs.meta = null;
    expect(await readCatalogSnapshot('natura-BR')).toBeNull();
  });

  it('lê os metadados e as partes', async () => {
    expect((await readCatalogSnapshot('natura-BR'))?.products).toHaveLength(3);
  });

  it('pegou a publicação no meio: tenta de novo uma vez', async () => {
    fs.chunks = [
      [chunk0, { ...chunk1, fetchedAt: 'antes' }],
      [chunk0, chunk1],
    ];
    expect((await readCatalogSnapshot('natura-BR'))?.products).toHaveLength(3);
    expect(fs.reads).toBe(2);
  });

  it('se continuar inconsistente, falha em vez de mostrar catálogo pela metade', async () => {
    fs.chunks = [[chunk0]];
    await expect(readCatalogSnapshot('natura-BR')).rejects.toThrow(InconsistentSnapshotError);
  });
});
