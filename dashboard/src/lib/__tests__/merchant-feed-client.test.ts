import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeMerchantFeedReport } from '@/test/fixtures';

const fs = vi.hoisted(() => ({
  report: null as object | null,
  chunks: [] as Record<string, unknown>[][],
  reads: 0,
}));
vi.mock('../firebase-client', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (...path: unknown[]) => path,
  collection: (...path: unknown[]) => path,
  getDoc: async () => {
    const report = fs.report;
    return { exists: () => report !== null, data: () => report };
  },
  getDocs: async () => {
    const chunks = fs.chunks[Math.min(fs.reads++, fs.chunks.length - 1)] ?? [];
    return { docs: chunks.map((c) => ({ data: () => c })) };
  },
}));

import {
  assembleMerchantFeedReport,
  InconsistentMerchantFeedError,
  readMerchantFeedReport,
} from '../merchant-feed-client';

const full = makeMerchantFeedReport();
const AT = full.fetchedAt;
const [first, ...rest] = Object.entries(full.items);
const split = { ...full, items: {}, itemChunks: 2, itemCount: Object.keys(full.items).length };
const chunk0 = { index: 0, fetchedAt: AT, items: Object.fromEntries([first]) };
const chunk1 = { index: 1, fetchedAt: AT, items: Object.fromEntries(rest) };

describe('assembleMerchantFeedReport', () => {
  it('análise num documento só volta como está', () => {
    expect(assembleMerchantFeedReport(full, [])).toEqual(full);
  });

  it('junta os itens das partes e tira os campos de controle', () => {
    const report = assembleMerchantFeedReport(split, [chunk1, chunk0]);
    expect(report.items).toEqual(full.items);
    expect(report).not.toHaveProperty('itemChunks');
    expect(report).not.toHaveProperty('itemCount');
  });

  it('recusa parte faltando, de outra rodada ou com itens a menos', () => {
    expect(() => assembleMerchantFeedReport(split, [chunk0])).toThrow(
      InconsistentMerchantFeedError,
    );
    expect(() =>
      assembleMerchantFeedReport(split, [chunk0, { ...chunk1, fetchedAt: 'antes' }]),
    ).toThrow(/rodadas diferentes/);
    expect(() => assembleMerchantFeedReport({ ...split, itemCount: 99 }, [chunk0, chunk1])).toThrow(
      /esperado 99/,
    );
  });
});

describe('readMerchantFeedReport', () => {
  beforeEach(() => {
    fs.report = null;
    fs.chunks = [];
    fs.reads = 0;
  });

  it('sem análise publicada devolve null', async () => {
    expect(await readMerchantFeedReport('avon-BR')).toBeNull();
  });

  it('documento único não lê as partes', async () => {
    fs.report = full;
    expect(await readMerchantFeedReport('natura-BR')).toEqual(full);
    expect(fs.reads).toBe(0);
  });

  it('pegou a publicação no meio: tenta de novo uma vez', async () => {
    fs.report = split;
    fs.chunks = [[chunk0], [chunk0, chunk1]];
    const report = await readMerchantFeedReport('avon-BR');
    expect(report?.items).toEqual(full.items);
    expect(fs.reads).toBe(2);
  });
});
