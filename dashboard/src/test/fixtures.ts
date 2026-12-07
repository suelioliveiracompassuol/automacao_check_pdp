import type {
  CatalogIssue,
  CatalogProduct,
  CatalogQualityReport,
  ProfileQuestionCoverage,
  CheckResult,
  MerchantFeedReport,
  MonitoringReport,
  PdpCheckResult,
  PerfIndexEntry,
  PerfMetrics,
  PerfRun,
  PerfSkuResult,
  ReportIndexEntry,
  SkuEntry,
} from '@/lib/types';

/** Fábricas de dados de teste: valores padrão válidos + overrides só do que importa no teste. */

export function makeFeature(overrides: Partial<CheckResult> = {}): CheckResult {
  return {
    feature: 'Avaliações',
    featureKey: 'reviews',
    passed: true,
    status: 'pass',
    message: 'ok',
    ...overrides,
  };
}

export function makeResult(overrides: Partial<PdpCheckResult> = {}): PdpCheckResult {
  return {
    sku: 'NATBRA-1',
    name: 'Produto 1',
    url: 'https://www.natura.com.br/p/produto-1/NATBRA-1',
    vendor: 'natura',
    country: 'br',
    timestamp: '2024-05-01T10:00:00Z',
    success: true,
    features: [makeFeature()],
    ...overrides,
  };
}

const summaryOf = (results: PdpCheckResult[]) => {
  const passed = results.filter((r) => r.success).length;
  return { total: results.length, passed, failed: results.length - passed, errors: 0 };
};

export function makeReport(overrides: Partial<MonitoringReport> = {}): MonitoringReport {
  const results = overrides.results ?? [makeResult()];
  return {
    runId: 'run_1',
    startTime: '2024-05-01T10:00:00Z',
    endTime: '2024-05-01T10:05:00Z',
    durationMs: 300_000,
    summary: summaryOf(results),
    results,
    ...overrides,
  };
}

export function makeIndexEntry(overrides: Partial<ReportIndexEntry> = {}): ReportIndexEntry {
  return {
    runId: 'run_1',
    startTime: '2024-05-01T10:00:00Z',
    endTime: '2024-05-01T10:05:00Z',
    durationMs: 300_000,
    summary: { total: 4, passed: 3, failed: 1, errors: 0 },
    jsonPath: 'reports/run_1/report.json',
    ...overrides,
  };
}

export function makeSku(overrides: Partial<SkuEntry> = {}): SkuEntry {
  return {
    id: 'NATBRA-1',
    sku: 'NATBRA-1',
    name: 'Produto 1',
    vendor: 'natura',
    country: 'BR',
    channel: 'ecommerce',
    expectedFeatures: [],
    ...overrides,
  };
}

export function makeMetrics(overrides: Partial<PerfMetrics> = {}): PerfMetrics {
  return {
    performanceScore: 92,
    startRender: 1200,
    lcp: 2500,
    cls: 0.05,
    tbt: 150,
    fcp: 1100,
    speedIndex: 2000,
    ttfb: 400,
    totalByteWeight: 2 * 1024 * 1024,
    requestCount: 80,
    ...overrides,
  };
}

export function makePerfSku(overrides: Partial<PerfSkuResult> = {}): PerfSkuResult {
  return {
    sku: 'NATBRA-108403',
    name: 'Perfume',
    pageType: 'PDPFull',
    url: 'https://www.natura.com.br/p/perfume/NATBRA-108403',
    success: true,
    median: makeMetrics(),
    runs: [],
    lcpElement: { nodeLabel: 'Imagem do produto', selector: 'img.main', snippet: '<img>' },
    opportunities: [{ id: 'unused-js', title: 'Reduzir JS não usado', savingsMs: 1200 }],
    reportJsonPath: 'run_1/NATBRA-108403.json',
    lighthouseVersion: '12.0.0',
    ...overrides,
  };
}

export function makePerfRun(overrides: Partial<PerfRun> = {}): PerfRun {
  return {
    runId: 'run_1',
    timestamp: '2024-05-01T10:00:00Z',
    formFactor: 'desktop',
    runsPerSku: 3,
    results: [makePerfSku()],
    ...overrides,
  };
}

export function makePerfIndexEntry(overrides: Partial<PerfIndexEntry> = {}): PerfIndexEntry {
  return {
    runId: 'run_1',
    timestamp: '2024-05-01T10:00:00Z',
    skus: [
      {
        sku: 'NATBRA-108403',
        name: 'Perfume',
        pageType: 'PDPFull',
        success: true,
        metrics: makeMetrics(),
      },
    ],
    ...overrides,
  };
}

export function makeCatalogProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  const sku = overrides.sku ?? 'NATBRA-1';
  return {
    sku,
    productId: sku,
    name: 'Produto',
    slug: 'produto',
    url: `https://www.natura.com.br/p/produto/${sku}`,
    isVariant: false,
    isBundle: false,
    available: true,
    stock: 10,
    regularPrice: 100,
    salePrice: 80,
    rating: 4.5,
    firstSeenAt: '2026-10-30T10:00:00.000Z',
    ...overrides,
  };
}

export function makeCatalogIssue(overrides: Partial<CatalogIssue> = {}): CatalogIssue {
  const sku = overrides.sku ?? 'NATBRA-226559';
  return {
    sku,
    name: 'Eau de Parfum Aura Alba Dourada 75ml',
    url: `https://www.natura.com.br/p/eau-de-parfum-aura-alba-dourada-75ml/${sku}`,
    available: true,
    rule: 'typeConcentration',
    severity: 'error',
    fields: ['Type of Product', 'Concentration'],
    message: 'Tipo "eau de parfum", mas a concentração é "deo parfum".',
    ...overrides,
  };
}

export function makeCatalogQualityReport(
  overrides: Partial<CatalogQualityReport> = {},
): CatalogQualityReport {
  return {
    operation: 'natura-BR',
    fetchedAt: '2026-11-03T10:00:00.000Z',
    source: { file: '/Impex/mccfeeds/NatBrazil/catalog_export_retrofit.psv', rows: 10 },
    checked: 8,
    rules: [
      {
        key: 'typeConcentration',
        label: 'Tipo × concentração',
        description: 'Tipo e concentração diferentes.',
      },
      {
        key: 'noteTypo',
        label: 'Nota com possível erro de digitação',
        description: 'Nota rara parecida com outra.',
      },
      { key: 'pdpLink', label: 'Link da PDP', description: 'Link sem o SKU.' },
    ],
    issues: [
      makeCatalogIssue(),
      makeCatalogIssue({
        sku: 'NATBRA-204451',
        name: 'Desodorante Colônia Luna Nuit 75 ml',
        available: false,
      }),
      makeCatalogIssue({
        rule: 'noteTypo',
        severity: 'warning',
        fields: ['Top Note'],
        message: '"licha" (seria "lichia"?)',
      }),
    ],
    ...overrides,
  };
}

/** Pergunta "química" com os números do export natura-BR de 07/12/2026 (dois campos). */
export function makeProfileQuestion(
  overrides: Partial<ProfileQuestionCoverage> = {},
): ProfileQuestionCoverage {
  return {
    key: 'hairChemistry',
    block: 'Cabelos',
    label: 'química',
    question: 'seu cabelo tem química?',
    answers: ['sim', 'não'],
    universeLabel: 'cabelos',
    universe: 228,
    fields: [
      {
        column: 'Treatment Type',
        filled: 160,
        empty: 68,
        values: [
          { value: 'antiqueda e crescimento', count: 17 },
          { value: 'brilho e proteção da cor', count: 8 },
        ],
      },
      {
        column: 'Hair Type',
        filled: 202,
        empty: 26,
        values: [
          { value: 'todos os tipos de cabelos', count: 125 },
          { value: 'para cabelos com coloração', count: 7 },
        ],
      },
    ],
    ...overrides,
  };
}

/**
 * Feed do Merchant Center com 4 itens: NATBRA-1 com campo obrigatório vazio (erro), NATBRA-PAI2
 * com título longo (alerta) fora de estoque, NATBRA-3 com link errado e NATBRA-4 sem problema.
 */
export function makeMerchantFeedReport(
  overrides: Partial<MerchantFeedReport> = {},
): MerchantFeedReport {
  return {
    operation: 'natura-BR',
    fetchedAt: '2026-12-04T10:00:00.000Z',
    source: {
      file: 'googleMerchantCenter.xml',
      lastModified: '2026-12-04T09:00:00.000Z',
      bytes: 1000,
    },
    storeLink: 'https://www.natura.com.br',
    totalItems: 4,
    inStock: 3,
    fields: [
      { tag: 'id', requirement: 'required', present: 4, filled: 4, empty: 0, distinctValues: 4 },
      { tag: 'title', requirement: 'required', present: 4, filled: 3, empty: 1, distinctValues: 3 },
      {
        tag: 'brand',
        requirement: 'merchantCenter',
        present: 4,
        filled: 0,
        empty: 4,
        distinctValues: 0,
      },
      {
        tag: 'gtin',
        requirement: 'dependent',
        present: 4,
        filled: 3,
        empty: 1,
        distinctValues: 3,
      },
      {
        tag: 'google_product_category',
        requirement: 'optional',
        present: 4,
        filled: 4,
        empty: 0,
        distinctValues: 1,
        topValue: { value: '473', count: 4 },
      },
      {
        tag: 'sale_price',
        requirement: 'optional',
        present: 2,
        filled: 2,
        empty: 2,
        distinctValues: 2,
      },
    ],
    rules: [
      {
        key: 'missingRequired',
        label: 'Campo obrigatório vazio',
        description: 'Falta um campo obrigatório.',
        severity: 'error',
        fields: ['g:description'],
        ids: ['NATBRA-1'],
      },
      {
        key: 'linkMismatch',
        label: 'Link do produto',
        description: 'Link fora do padrão.',
        severity: 'error',
        fields: ['g:link'],
        ids: ['NATBRA-3'],
        details: { 'NATBRA-3': 'fora de https://www.natura.com.br' },
      },
      {
        key: 'invalidGtin',
        label: 'GTIN inválido',
        description: 'Dígito verificador.',
        severity: 'error',
        fields: ['g:gtin'],
        ids: [],
      },
      {
        key: 'longTitle',
        label: 'Título com mais de 150 caracteres',
        description: 'O Google corta o título.',
        severity: 'warning',
        fields: ['g:title'],
        ids: ['NATBRA-PAI2'],
        details: { 'NATBRA-PAI2': '160 caracteres' },
      },
    ],
    items: {
      'NATBRA-1': { title: 'Batom Matte Faces', inStock: true },
      'NATBRA-PAI2': { title: 'Corretivo Una', inStock: false },
      'NATBRA-3': {
        title: 'Shampoo Mamãe e Bebê',
        inStock: true,
        link: 'https://www.natura.com.br/p/x/OUTRO',
      },
      // Só abaixo de uma oportunidade: não é item com problema.
      'NATBRA-4': { title: 'Óleo Ekos Castanha', inStock: true },
    },
    ...overrides,
  };
}

/** Oportunidades do Google (descrição abaixo de 500 e imagem não medida), para somar às regras. */
export const MERCHANT_FEED_OPPORTUNITY_RULES: MerchantFeedReport['rules'] = [
  {
    key: 'descriptionLength',
    label: 'Descrição com menos de 500 caracteres',
    description: 'Oportunidade do Google: conta só o texto.',
    severity: 'opportunity',
    fields: ['g:description'],
    metric: '% items with description length >= 500',
    benchmark: 80,
    ids: ['NATBRA-4', 'NATBRA-PAI2', 'NATBRA-1'],
    details: {
      'NATBRA-4': '480 caracteres',
      'NATBRA-PAI2': '320 caracteres',
      'NATBRA-1': '0 caracteres',
    },
  },
  {
    key: 'imageQuality',
    label: 'Imagem principal menor que 1500×1500',
    description: 'Oportunidade do Google: mede a g:image_link.',
    severity: 'opportunity',
    fields: ['g:image_link'],
    metric: '% items with image quality >= 1500x1500',
    benchmark: 55,
    ids: [],
    skipped: true,
  },
];

export function makeMerchantFeedReportWithOpportunities(): MerchantFeedReport {
  const report = makeMerchantFeedReport();
  return { ...report, rules: [...report.rules, ...MERCHANT_FEED_OPPORTUNITY_RULES] };
}
