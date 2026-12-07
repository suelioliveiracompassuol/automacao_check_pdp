import type {
  FeedFieldRequirement,
  FeedFieldStats,
  FeedRuleResult,
  FeedSeverity,
  MerchantFeedReport,
} from './types';

/** Um problema de um item: a análise publicada vem agrupada por regra (só os ids). */
export interface FeedIssue {
  id: string;
  title: string;
  inStock: boolean;
  url: string | null;
  rule: string;
  ruleLabel: string;
  severity: FeedSeverity;
  detail?: string;
}

/** Os três níveis de exigência da especificação do Google (answer/7052112). */
export type GoogleRequirementLevel = 'required' | 'dependent' | 'optional';

/** Rótulo e texto de cada nível, como na especificação do Google (answer/7052112). */
export const GOOGLE_REQUIREMENT_LEVELS: Record<
  GoogleRequirementLevel,
  { label: string; description: string }
> = {
  required: {
    label: 'Obrigatório',
    description:
      'envie o atributo. Caso contrário, seu produto não poderá ser veiculado em anúncios e listagens sem custo financeiro.',
  },
  dependent: {
    label: 'Depende',
    description:
      'será ou não preciso enviar esse atributo dependendo do produto ou dos países em que os produtos são veiculados.',
  },
  optional: {
    label: 'Opcional',
    description: 'envie o atributo se quiser melhorar a performance do seu produto.',
  },
};

/**
 * Nível do Google de cada exigência. A marca (merchantCenter) é obrigatória no Google, mas vai
 * vazia no arquivo (pode estar sendo preenchida no Merchant Center). Valores de análises antigas
 * ("recommended", "conditional") caem em Depende.
 */
export function requirementLevel(
  requirement: FeedFieldRequirement | string,
): GoogleRequirementLevel {
  if (requirement === 'required' || requirement === 'merchantCenter') {
    return 'required';
  }
  return requirement === 'optional' ? 'optional' : 'dependent';
}

export const requirementLabel = (requirement: FeedFieldRequirement | string): string =>
  GOOGLE_REQUIREMENT_LEVELS[requirementLevel(requirement)].label;

/**
 * Link da PDP do item. O feed só traz o link completo quando ele é o problema (para caber num
 * documento do Firestore); nos demais a PDP abre pelo código do SKU, com qualquer slug.
 */
export function itemUrl(report: MerchantFeedReport, id: string): string | null {
  const item = report.items[id];
  if (item?.link) {
    return item.link;
  }
  if (!report.storeLink || id.startsWith('(')) {
    return null;
  }
  return `${report.storeLink}/p/produto/${encodeURIComponent(id)}`;
}

/** Erros primeiro, na ordem das regras do monitor; dentro da regra, na ordem do feed. */
export function flattenIssues(report: MerchantFeedReport): FeedIssue[] {
  const ordered = [
    ...report.rules.filter((r) => r.severity === 'error'),
    ...report.rules.filter((r) => r.severity === 'warning'),
  ];
  return ordered.flatMap((rule) =>
    rule.ids.map((id) => ({
      id,
      title: report.items[id]?.title ?? '',
      inStock: report.items[id]?.inStock ?? false,
      url: itemUrl(report, id),
      rule: rule.key,
      ruleLabel: rule.label,
      severity: rule.severity,
      ...(rule.details?.[id] ? { detail: rule.details[id] } : {}),
    })),
  );
}

export type FeedSeverityFilter = 'all' | FeedSeverity;

export interface FeedFilters {
  query: string;
  severity: FeedSeverityFilter;
  rule: string | null;
  /** Item fora de estoque não aparece nos anúncios; por padrão fica de fora. */
  onlyInStock: boolean;
}

export const DEFAULT_FEED_FILTERS: FeedFilters = {
  query: '',
  severity: 'all',
  rule: null,
  onlyInStock: false,
};

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export function filterFeedIssues(issues: FeedIssue[], filters: FeedFilters): FeedIssue[] {
  const query = normalize(filters.query.trim());
  return issues.filter((issue) => {
    if (filters.onlyInStock && !issue.inStock) {
      return false;
    }
    if (filters.severity !== 'all' && issue.severity !== filters.severity) {
      return false;
    }
    if (filters.rule && issue.rule !== filters.rule) {
      return false;
    }
    if (query) {
      return normalize(`${issue.id} ${issue.title} ${issue.detail ?? ''}`).includes(query);
    }
    return true;
  });
}

export interface FeedRuleSummary extends FeedRuleResult {
  count: number;
}

export interface FeedSummary {
  totalItems: number;
  inStock: number;
  errors: number;
  warnings: number;
  /** Itens com pelo menos um erro (reprovados ou limitados no Merchant Center). */
  itemsWithErrors: number;
  /** Itens sem nenhum problema. */
  cleanItems: number;
  /** Uma entrada por regra, na ordem do monitor, mesmo as sem problema. */
  rules: FeedRuleSummary[];
}

export function summarizeFeed(report: MerchantFeedReport, onlyInStock: boolean): FeedSummary {
  const keep = (id: string) => !onlyInStock || report.items[id]?.inStock === true;
  const rules = report.rules.map((rule) => ({ ...rule, count: rule.ids.filter(keep).length }));
  const sum = (severity: FeedSeverity) =>
    rules.filter((r) => r.severity === severity).reduce((n, r) => n + r.count, 0);
  const withErrors = new Set(
    report.rules.filter((r) => r.severity === 'error').flatMap((r) => r.ids.filter(keep)),
  );
  const flagged = Object.keys(report.items).filter(keep).length;
  const total = onlyInStock ? report.inStock : report.totalItems;
  return {
    totalItems: total,
    inStock: report.inStock,
    errors: sum('error'),
    warnings: sum('warning'),
    itemsWithErrors: withErrors.size,
    cleanItems: Math.max(0, total - flagged),
    rules,
  };
}

/** Observação para campo obrigatório que vai vazio no arquivo de propósito (ex.: marca). */
export const MERCHANT_CENTER_NOTE =
  'Vai vazio no arquivo; pode estar sendo preenchido no Google Merchant Center.';

/** Observação da tabela de campos (hoje só para campo obrigatório vazio de propósito, como a marca). */
export function fieldNote(field: FeedFieldStats): string | null {
  return field.requirement === 'merchantCenter' && field.empty > 0 ? MERCHANT_CENTER_NOTE : null;
}

/** % preenchido de uma tag (0 a 100). */
export function fillRate(field: FeedFieldStats, totalItems: number): number {
  return totalItems > 0 ? (field.filled / totalItems) * 100 : 0;
}

const cell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;

/** Tabela de preenchimento, no formato da planilha que o time montava à mão. */
export function fieldsToCsv(report: MerchantFeedReport): string {
  const header = [
    'Campo',
    'Exigência',
    'Presentes na tag',
    'Preenchidos',
    'Vazios/ausentes',
    '% preenchido',
    'Valores distintos',
    'Observação',
  ];
  const lines = report.fields.map((f) =>
    [
      `g:${f.tag}`,
      requirementLabel(f.requirement),
      f.present,
      f.filled,
      f.empty,
      fillRate(f, report.totalItems).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%',
      f.distinctValues,
      fieldNote(f) ?? '',
    ]
      .map(cell)
      .join(';'),
  );
  return [
    header.map(cell).join(';'),
    ...lines,
    '',
    [cell('Total de itens'), cell(report.totalItems)].join(';'),
  ].join('\r\n');
}

/** Problemas filtrados, para mandar ao time do feed (";" abre no Excel pt-BR). */
export function feedIssuesToCsv(issues: FeedIssue[]): string {
  const header = ['g:id', 'Título', 'Severidade', 'Regra', 'Detalhe', 'Em estoque', 'Link'];
  const lines = issues.map((i) =>
    [
      i.id,
      i.title,
      i.severity === 'error' ? 'erro' : 'alerta',
      i.ruleLabel,
      i.detail ?? '',
      i.inStock ? 'sim' : 'não',
      i.url ?? '',
    ]
      .map(cell)
      .join(';'),
  );
  return [header.map(cell).join(';'), ...lines].join('\r\n');
}
