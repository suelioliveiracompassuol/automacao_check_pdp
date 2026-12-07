/**
 * Dashboard types — standalone, no Playwright dependency.
 * Mirrors the report JSON structure from the PDP Monitor.
 */

export type Status = 'pass' | 'fail' | 'disabled' | 'na' | 'error' | 'warning';

/** Defaults to 'web' when omitted on a report/index entry (legacy reports predate this field). */
export type Platform = 'web' | 'android' | 'ios';

export interface CheckResult {
  feature: string;
  featureKey: string;
  passed: boolean;
  status: Status;
  message: string;
  details?: Record<string, unknown>;
  flagKey?: string;
  flagValue?: unknown;
  /** Só em checks com falha: true quando não falhava no run anterior do SKU. */
  newFailure?: boolean;
  /** Desde quando a falha persiste (até onde o histórico alcança). */
  failingSince?: string;
}

export interface PdpCheckResult {
  sku: string;
  name: string;
  url: string;
  vendor: string;
  country: string;
  channel?: string;
  /** Platform the check ran on. Defaults to 'web' when omitted (legacy reports). */
  platform?: Platform;
  timestamp: string;
  success: boolean;
  loadTime?: number;
  features: CheckResult[];
  error?: string;
  /** A PDP respondeu 404/410: produto fora do catálogo. Aviso, não falha (success fica true). */
  unavailable?: string;
  pageScreenshot?: string;
  /** Android: one screenshot per step of the check, in order */
  stepScreenshots?: StepScreenshot[];
  remoteConfigFlags?: Record<string, unknown>;
  commerceFeatureFlags?: Record<string, unknown>;
}

export interface StepScreenshot {
  label: string;
  /** Relative to the run folder, e.g. "screenshots/NATBRA-1/01-pdp-aberta.png" */
  path: string;
}

/** De onde veio a lista de SKUs da execução: Firestore, ou o fallback config/skus.json. */
export type SkuSource = 'firestore' | 'json';

export interface MonitoringReport {
  runId: string;
  startTime: string;
  endTime: string;
  durationMs: number;
  /** Ausente em execuções anteriores a este campo. */
  skuSource?: SkuSource;
  summary: {
    total: number;
    passed: number;
    failed: number;
    errors: number;
    /** PDPs que responderam 404/410 (produto indisponível). */
    unavailable?: number;
    /** Checks com falha que não falhavam no run anterior do SKU. */
    newFailures?: number;
  };
  results: PdpCheckResult[];
}

export interface ReportIndexEntry {
  runId: string;
  startTime: string;
  endTime: string;
  durationMs: number;
  skuSource?: SkuSource;
  summary: {
    total: number;
    passed: number;
    failed: number;
    errors: number;
    /** PDPs que responderam 404/410 (produto indisponível). */
    unavailable?: number;
    /** Checks com falha que não falhavam no run anterior do SKU. */
    newFailures?: number;
  };
  /** Present for web runs (static report.html); Android runs are JSON-only. */
  htmlPath?: string;
  /** Caminho do report.json; vazio para runs que só existem como resumo no Firestore. */
  jsonPath: string;
  /** Defaults to 'web' when omitted (legacy reports). */
  platform?: Platform;
}

export interface ReportIndex {
  reports: ReportIndexEntry[];
}

export type Vendor = 'natura' | 'avon';
export type Country = 'BR' | 'AR' | 'CL' | 'CO' | 'MX' | 'PE';
export type Channel = 'ecommerce' | 'socialcommerce';

export type FeatureKey =
  | 'reviews'
  | 'aiReviewSummary'
  | 'reviewFilter'
  | 'reviewSort'
  | 'reviewPhotos'
  | 'reviewRecommendation'
  | 'brandShowcase'
  | 'recommendationShowcase'
  | 'shopTheSet'
  | 'images'
  | 'ratingConsistency'
  | 'rating'
  | 'addToCart'
  | 'favoriteButton'
  | 'productVariations'
  | 'contentBanners'
  | 'coupons'
  | 'giftModule'
  | 'topRatedBadge'
  | 'minStockBadge';

export interface SkuEntry {
  id: string;
  sku: string;
  name: string;
  slug?: string;
  vendor: Vendor;
  country: Country;
  channel: Channel;
  expectedFeatures: FeatureKey[];
}

export interface PerfMetrics {
  performanceScore: number | null; // 0-100
  startRender?: number | null; // ms, equivalente ao StartRender do WebPageTest (ausente em rodadas antigas)
  lcp: number | null; // ms
  cls: number | null;
  tbt: number | null; // ms
  fcp: number | null; // ms
  speedIndex: number | null; // ms
  ttfb: number | null; // ms
  totalByteWeight: number | null; // bytes
  requestCount: number | null;
}

export interface PerfLcpElement {
  nodeLabel: string | null;
  selector: string | null;
  snippet: string | null;
}

export interface PerfOpportunity {
  id: string;
  title: string;
  savingsMs: number;
}

/** Tipo de PDP, igual ao da automação de Web Vitals do site geral (WebPageTest). */
export type PerfPageType = 'PDPFull' | 'PDPLow';

export interface PerfSkuResult {
  sku: string;
  name: string;
  pageType?: PerfPageType;
  url: string;
  success: boolean;
  error?: string;
  median: PerfMetrics | null; // métricas da execução mediana
  runs: PerfMetrics[]; // todas as execuções válidas
  lcpElement: PerfLcpElement | null;
  opportunities: PerfOpportunity[];
  /** Relatório completo do Lighthouse (LHR), relativo a docs/perf, ex.: "run_123/NATBRA-108403.json".
   * Ausente em rodadas antigas (que geravam HTML) e removido pelo workflow após 10 dias. */
  reportJsonPath?: string | null;
  lighthouseVersion: string | null;
}

export interface PerfRun {
  runId: string; // "run_<Date.now()>"
  timestamp: string; // ISO
  formFactor: 'desktop';
  runsPerSku: number;
  /** Condições do teste, equivalentes ao WebPageTest (ausente em rodadas antigas). */
  conditions?: {
    connectivity: string;
    downKbps: number;
    upKbps: number;
    rttMs: number;
    viewport: string;
    consentCookie: boolean;
  };
  results: PerfSkuResult[];
}

export interface PerfIndexEntry {
  runId: string;
  timestamp: string;
  skus: {
    sku: string;
    name: string;
    pageType?: PerfPageType;
    success: boolean;
    metrics: PerfMetrics | null;
  }[];
}

export interface PerfIndex {
  runs: PerfIndexEntry[]; // mais recente primeiro, máx. 365
}

/**
 * Catálogo do SFCC (`npm run catalog` no monitor): um PDP por SKU, com a data em que o SKU
 * apareceu pela primeira vez num download. O feed não traz data de lançamento, então os
 * produtos novos são os que surgem depois do primeiro download (`baselineAt`).
 */
export interface CatalogProduct {
  sku: string;
  /** Produto pai das variações (NATBRA-PAI…); nos demais, o próprio SKU. */
  productId: string;
  name: string;
  slug: string;
  url: string;
  image?: string;
  brand?: string;
  /** CategoryName (ex.: "corpo e banho"). */
  category?: string;
  /** PrimaryCategory: subcategoria (ex.: "hidratante"). Ausente em snapshots antigos. */
  primaryCategory?: string;
  /** CategoryID: id da categoria no SFCC (ex.: "corpo-e-banho"). Ausente em snapshots antigos. */
  categoryId?: string;
  productType?: string;
  isVariant: boolean;
  isBundle: boolean;
  available: boolean;
  /** StockLevel. Só no snapshot local (reports/catalog): o publicado no Firestore sai sem estoque. */
  stock?: number | null;
  regularPrice: number | null;
  salePrice: number | null;
  rating: number | null;
  firstSeenAt: string;
}

export interface CatalogSnapshot {
  /** vendor-COUNTRY, ex.: natura-BR. */
  operation: string;
  fetchedAt: string;
  baselineAt: string;
  source: { file: string; lastModified?: string; rows: number };
  products: CatalogProduct[];
}

/** Validação do catálogo só com o arquivo (`<operação>.quality.json`, gerado por `npm run catalog`). */
export type CatalogIssueSeverity = 'error' | 'warning';

export interface CatalogRule {
  /** Ex.: typeConcentration, nameVolume. As regras vêm do monitor, junto com o relatório. */
  key: string;
  label: string;
  description: string;
}

export interface CatalogIssue {
  sku: string;
  name: string;
  url: string;
  available: boolean;
  rule: string;
  severity: CatalogIssueSeverity;
  /** Colunas do arquivo envolvidas, ex.: ["Type of Product", "Concentration"]. */
  fields: string[];
  message: string;
}

export interface CatalogQualityReport {
  operation: string;
  fetchedAt: string;
  source: CatalogSnapshot['source'];
  checked: number;
  rules: CatalogRule[];
  issues: CatalogIssue[];
  /** Ausente em validações publicadas antes da aba de atributos de perfil. */
  profileCoverage?: CatalogProfileCoverage;
}

/** Um campo do cadastro sugerido para uma pergunta de perfil, nos PDPs da pergunta. */
export interface ProfileFieldCoverage {
  column: string;
  filled: number;
  empty: number;
  /** Cada valor como o export escreve, com quantos PDPs o têm (mais comum primeiro). */
  values: { value: string; count: number }[];
}

export interface ProfileQuestionCoverage {
  key: string;
  block: string;
  label: string;
  question: string;
  answers: string[];
  universeLabel: string;
  /** PDPs disponíveis da categoria da pergunta. */
  universe: number;
  fields: ProfileFieldCoverage[];
}

export interface CatalogProfileCoverage {
  questions: ProfileQuestionCoverage[];
}

/**
 * Análise do feed do Google Merchant Center (`npm run merchant-feed` no monitor), publicada em
 * `merchantFeedQuality/{operação}` no Firestore. Cópia dos tipos de `src/merchantFeed/types.ts`.
 */
/** merchantCenter: obrigatório no Google, mas preenchido no próprio Merchant Center (ex.: marca). */
export type FeedFieldRequirement = 'required' | 'merchantCenter' | 'dependent' | 'optional';

export interface FeedFieldStats {
  /** Tag sem o namespace, ex.: "brand" (g:brand). */
  tag: string;
  requirement: FeedFieldRequirement;
  /** Itens com a tag, mesmo vazia. */
  present: number;
  /** Itens com a tag preenchida. */
  filled: number;
  /** Itens com a tag vazia ou ausente. */
  empty: number;
  distinctValues: number;
  /** Valor que cobre a maioria dos itens (ex.: a mesma categoria para o feed todo). */
  topValue?: { value: string; count: number };
}

/**
 * opportunity: métrica da "Prioritization list" do Google (ex.: % de itens com descrição de 500+
 * caracteres). Não reprova o item; não conta como erro, alerta nem item com problema.
 */
export type FeedSeverity = 'error' | 'warning' | 'opportunity';

export interface FeedRuleResult {
  key: string;
  label: string;
  description: string;
  severity: FeedSeverity;
  fields: string[];
  /** g:id dos itens que quebram a regra. */
  ids: string[];
  details?: Record<string, string>;
  /** Oportunidades: a métrica como o Google escreve. */
  metric?: string;
  /** Oportunidades: % de itens que o Google espera que atinjam o mínimo (0 a 100). */
  benchmark?: number;
  /** Itens avaliados, quando não foram todos (imagens que não deu para baixar). */
  evaluated?: number;
  /** Não medido nesta rodada (medição de imagens desligada). */
  skipped?: boolean;
}

export interface FeedItemSummary {
  title: string;
  inStock: boolean;
  /** Só quando o próprio link é o problema; os demais são montados com storeLink + id. */
  link?: string;
}

export interface MerchantFeedReport {
  operation: string;
  fetchedAt: string;
  source: { file: string; lastModified?: string; bytes: number };
  storeLink?: string;
  totalItems: number;
  inStock: number;
  fields: FeedFieldStats[];
  rules: FeedRuleResult[];
  /** Itens com pelo menos um problema ou abaixo de uma oportunidade, por g:id. */
  items: Record<string, FeedItemSummary>;
}
