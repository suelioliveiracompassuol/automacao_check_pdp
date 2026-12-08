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

const SEVERITY_ORDER: FeedSeverity[] = ['error', 'warning', 'opportunity'];

export const SEVERITY_LABEL: Record<FeedSeverity, string> = {
  error: 'Erro',
  warning: 'Alerta',
  opportunity: 'Oportunidade',
};

/**
 * Erros, alertas e por fim as oportunidades, na ordem das regras do monitor; dentro da regra, na
 * ordem em que o monitor publicou (descrição: as mais perto do mínimo primeiro).
 */
export function flattenIssues(report: MerchantFeedReport): FeedIssue[] {
  const ordered = SEVERITY_ORDER.flatMap((severity) =>
    report.rules.filter((r) => r.severity === severity),
  );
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

/** Um item com todos os seus problemas (uma linha por SKU na lista). */
export interface FeedItemIssues {
  id: string;
  title: string;
  inStock: boolean;
  url: string | null;
  problems: FeedIssue[];
}

/**
 * Junta os problemas de cada item numa entrada só. Os itens ficam na ordem do primeiro problema
 * (como a lista já vem com erros primeiro, o item com erro aparece antes); dentro do item, na
 * mesma ordem.
 */
export function groupIssuesByItem(issues: FeedIssue[]): FeedItemIssues[] {
  const byId = new Map<string, FeedItemIssues>();
  for (const issue of issues) {
    const item = byId.get(issue.id);
    if (item) {
      item.problems.push(issue);
    } else {
      byId.set(issue.id, {
        id: issue.id,
        title: issue.title,
        inStock: issue.inStock,
        url: issue.url,
        problems: [issue],
      });
    }
  }
  return [...byId.values()];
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
  /** Oportunidades: % de itens que atingem o mínimo (0 a 100); null se não foi medido. */
  rate?: number | null;
}

export interface FeedSummary {
  totalItems: number;
  inStock: number;
  errors: number;
  warnings: number;
  /** Itens abaixo de uma oportunidade do Google (somando as oportunidades). */
  opportunities: number;
  /** Itens com pelo menos um erro (reprovados ou limitados no Merchant Center). */
  itemsWithErrors: number;
  /** Itens sem nenhum problema. */
  cleanItems: number;
  /** Uma entrada por regra, na ordem do monitor, mesmo as sem problema. */
  rules: FeedRuleSummary[];
}

export function summarizeFeed(report: MerchantFeedReport, onlyInStock: boolean): FeedSummary {
  const keep = (id: string) => !onlyInStock || report.items[id]?.inStock === true;
  const total = onlyInStock ? report.inStock : report.totalItems;
  const rules = report.rules.map((rule): FeedRuleSummary => {
    const count = rule.ids.filter(keep).length;
    if (rule.severity !== 'opportunity') {
      return { ...rule, count };
    }
    // Imagens que não deu para baixar ficam de fora da conta (só no feed todo: não se sabe
    // quantas delas estão em estoque).
    const base = !onlyInStock && rule.evaluated !== undefined ? rule.evaluated : total;
    const rate = rule.skipped || base === 0 ? null : (Math.max(0, base - count) / base) * 100;
    return { ...rule, count, rate };
  });
  const sum = (severity: FeedSeverity) =>
    rules.filter((r) => r.severity === severity).reduce((n, r) => n + r.count, 0);
  const withErrors = new Set(
    report.rules.filter((r) => r.severity === 'error').flatMap((r) => r.ids.filter(keep)),
  );
  // Item só abaixo de uma oportunidade do Google não tem problema.
  const flagged = new Set(
    report.rules.filter((r) => r.severity !== 'opportunity').flatMap((r) => r.ids.filter(keep)),
  ).size;
  return {
    totalItems: total,
    inStock: report.inStock,
    errors: sum('error'),
    warnings: sum('warning'),
    opportunities: sum('opportunity'),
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
      SEVERITY_LABEL[i.severity].toLowerCase(),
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
