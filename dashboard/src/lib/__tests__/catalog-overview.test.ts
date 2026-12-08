import { describe, it, expect } from 'vitest';
import {
  makeCatalogQualityReport,
  makeMerchantFeedReport,
  makeMerchantFeedReportWithOpportunities,
  makeProfileQuestion,
} from '@/test/fixtures';
import {
  catalogRuleRows,
  catalogTotals,
  feedFieldRows,
  feedRuleRows,
  feedTotals,
  overviewColumns,
  profileFillRate,
} from '../catalog-overview';

const LEVELS = ['required', 'dependent', 'optional'];

describe('overviewColumns', () => {
  it('uma coluna por operação, na ordem das operações', () => {
    const columns = overviewColumns({});
    expect(columns.map((c) => c.operation.key)).toEqual(['natura-BR', 'avon-BR']);
    expect(columns.every((c) => c.quality === null && c.feed === null)).toBe(true);
  });
});

describe('feed', () => {
  it('totais com os mesmos números da página do feed', () => {
    expect(feedTotals(makeMerchantFeedReport())).toEqual({
      totalItems: 4,
      inStock: 3,
      // id 4/4 + title 3/4 (a marca, preenchida no Merchant Center, fica de fora)
      requiredFill: 87.5,
      requiredComplete: 1,
      requiredTotal: 2,
      errors: 2,
      warnings: 1,
      itemsWithErrors: 2,
      cleanItems: 1,
    });
  });

  it('leitura só do documento principal (sem os itens) dá os mesmos totais', () => {
    const feed = makeMerchantFeedReport();
    expect(feedTotals({ ...feed, items: {} })).toEqual(feedTotals(feed));
  });

  it('uma linha por tag, na ordem de exigência do Google, com o % de cada operação', () => {
    const columns = overviewColumns({
      'natura-BR': { quality: null, feed: makeMerchantFeedReport() },
    });
    const rows = feedFieldRows(columns);
    expect(rows.slice(0, 3).map((r) => r.tag)).toEqual(['id', 'title', 'brand']);
    const levels = rows.map((r) => LEVELS.indexOf(r.level));
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    const title = rows.find((r) => r.tag === 'title')!;
    expect(title.cells[0]).toEqual({ filled: 3, total: 4, rate: 75 });
    // Sem análise publicada (Avon BR): célula vazia.
    expect(title.cells[1]).toBeNull();
  });

  it('tag que o arquivo de uma operação não manda fica vazia só nela', () => {
    const natura = makeMerchantFeedReport();
    const avon = {
      ...makeMerchantFeedReport(),
      fields: natura.fields.filter((f) => f.tag !== 'gtin'),
    };
    const rows = feedFieldRows(
      overviewColumns({
        'natura-BR': { quality: null, feed: natura },
        'avon-BR': { quality: null, feed: avon },
      }),
    );
    const gtin = rows.find((r) => r.tag === 'gtin')!;
    expect(gtin.cells[0]).not.toBeNull();
    expect(gtin.cells[1]).toBeNull();
  });

  it('uma linha por regra: erros, alertas e oportunidades (% que atinge o mínimo)', () => {
    const columns = overviewColumns({
      'natura-BR': { quality: null, feed: makeMerchantFeedReportWithOpportunities() },
    });
    const rows = feedRuleRows(columns);
    expect(rows.map((r) => r.severity)).toEqual([
      'error',
      'error',
      'error',
      'warning',
      'opportunity',
      'opportunity',
    ]);
    expect(rows.find((r) => r.key === 'missingRequired')!.cells[0]).toEqual({ count: 1 });
    expect(rows.find((r) => r.key === 'invalidGtin')!.cells[0]).toEqual({ count: 0 });
    const description = rows.find((r) => r.key === 'descriptionLength')!;
    expect(description.benchmark).toBeDefined();
    expect(description.cells[0]).toEqual({ count: 3, rate: 25 });
    expect(description.cells[1]).toBeNull();
  });
});

describe('catálogo', () => {
  it('totais e % de perfil com os mesmos números da página de qualidade', () => {
    const quality = makeCatalogQualityReport({
      profileCoverage: { questions: [makeProfileQuestion()] },
    });
    expect(catalogTotals(quality)).toEqual({
      checked: 8,
      errors: 2,
      warnings: 1,
      affectedSkus: 2,
      // (160 + 202) / (228 + 228)
      profileFill: (362 / 456) * 100,
    });
  });

  it('uma linha por regra da validação, com erros e alertas de cada coluna', () => {
    const rows = catalogRuleRows(
      overviewColumns({ 'natura-BR': { quality: makeCatalogQualityReport(), feed: null } }),
    );
    expect(rows.map((r) => r.key)).toEqual(['typeConcentration', 'noteTypo', 'pdpLink']);
    expect(rows.map((r) => r.cells[0])).toEqual([
      { errors: 2, warnings: 0 },
      { errors: 0, warnings: 1 },
      { errors: 0, warnings: 0 },
    ]);
    expect(rows[0].cells[1]).toBeNull();
  });
});

describe('profileFillRate', () => {
  it('null sem atributos de perfil', () => {
    expect(profileFillRate(undefined)).toBeNull();
    expect(profileFillRate({ questions: [] })).toBeNull();
  });
});
