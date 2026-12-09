import { CATALOG_OPERATIONS, type CatalogOperation } from './catalog-operations';
import { summarizeQuality } from './catalog-quality';
import { requirementLevel, summarizeFeed, type GoogleRequirementLevel } from './merchant-feed';
import type {
  CatalogProfileCoverage,
  CatalogQualityReport,
  FeedFieldRequirement,
  FeedSeverity,
  MerchantFeedReport,
} from './types';

/**
 * Matrizes de /catalogo: uma coluna por operação e uma linha por
 * item (tag do feed, regra, total). Usa os mesmos relatórios e os mesmos resumos das páginas de
 * cada operação, então os números batem com elas.
 */
export interface OverviewReports {
  quality: CatalogQualityReport | null;
  feed: MerchantFeedReport | null;
}

/** Uma operação com os seus relatórios (null quando ainda não há publicado). */
export interface OverviewColumn {
  operation: CatalogOperation;
  quality: CatalogQualityReport | null;
  feed: MerchantFeedReport | null;
}

/** Colunas na ordem de CATALOG_OPERATIONS. */
export function overviewColumns(
  reports: Record<string, OverviewReports | undefined>,
  operations: CatalogOperation[] = CATALOG_OPERATIONS,
): OverviewColumn[] {
  return operations.map((operation) => {
    const { quality = null, feed = null } = reports[operation.key] ?? {};
    return { operation, quality, feed };
  });
}

export const columnName = (column: Pick<OverviewColumn, 'operation'>) => column.operation.label;

/** % de todas as colunas de perfil preenchidas, somando as perguntas. */
export function profileFillRate(coverage: CatalogProfileCoverage | undefined): number | null {
  const fields = coverage?.questions.flatMap((q) => q.fields) ?? [];
  const total = fields.reduce((n, f) => n + f.filled + f.empty, 0);
  return total > 0 ? (fields.reduce((n, f) => n + f.filled, 0) / total) * 100 : null;
}

// ---------------------------------------------------------------- feed

export interface FeedTotals {
  totalItems: number;
  inStock: number;
  /** % preenchido somando as tags obrigatórias que o arquivo manda (a marca, preenchida no Merchant Center, fica de fora). */
  requiredFill: number | null;
  /** Tags obrigatórias preenchidas em todos os itens / total de tags obrigatórias. */
  requiredComplete: number;
  requiredTotal: number;
  errors: number;
  warnings: number;
  itemsWithErrors: number;
  cleanItems: number;
}

export function feedTotals(report: MerchantFeedReport): FeedTotals {
  const summary = summarizeFeed(report, false);
  const required = report.fields.filter((f) => f.requirement === 'required');
  const slots = required.length * report.totalItems;
  return {
    totalItems: report.totalItems,
    inStock: report.inStock,
    requiredFill: slots > 0 ? (required.reduce((n, f) => n + f.filled, 0) / slots) * 100 : null,
    requiredComplete: required.filter((f) => f.filled >= report.totalItems).length,
    requiredTotal: required.length,
    errors: summary.errors,
    warnings: summary.warnings,
    itemsWithErrors: summary.itemsWithErrors,
    cleanItems: summary.cleanItems,
  };
}

export interface FeedFieldCell {
  filled: number;
  total: number;
  /** 0 a 100. */
  rate: number;
}

export interface FeedFieldRow {
  tag: string;
  requirement: FeedFieldRequirement;
  level: GoogleRequirementLevel;
  /** Uma por coluna; null quando a operação não tem análise ou o arquivo não manda a tag. */
  cells: (FeedFieldCell | null)[];
}

const LEVEL_ORDER: GoogleRequirementLevel[] = ['required', 'dependent', 'optional'];

/** Uma linha por tag que algum feed manda: obrigatórias, depois as que dependem, depois opcionais. */
export function feedFieldRows(columns: OverviewColumn[]): FeedFieldRow[] {
  const tags = new Map<string, FeedFieldRequirement>();
  for (const column of columns) {
    for (const field of column.feed?.fields ?? []) {
      if (!tags.has(field.tag)) {
        tags.set(field.tag, field.requirement);
      }
    }
  }
  const rows = [...tags].map(([tag, requirement]): FeedFieldRow => ({
    tag,
    requirement,
    level: requirementLevel(requirement),
    cells: columns.map((column) => {
      const field = column.feed?.fields.find((f) => f.tag === tag);
      if (!column.feed || !field) {
        return null;
      }
      const total = column.feed.totalItems;
      return { filled: field.filled, total, rate: total > 0 ? (field.filled / total) * 100 : 0 };
    }),
  }));
  return rows.sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level));
}

export interface FeedRuleCell {
  /** Itens que quebram a regra (ou, nas oportunidades, abaixo do mínimo). */
  count: number;
  /** Oportunidades: % de itens que atingem o mínimo; null se não foi medido. */
  rate?: number | null;
}

export interface FeedRuleRow {
  key: string;
  label: string;
  severity: FeedSeverity;
  /** Oportunidades: % que o Google espera. */
  benchmark?: number;
  cells: (FeedRuleCell | null)[];
}

const SEVERITY_ORDER: FeedSeverity[] = ['error', 'warning', 'opportunity'];

/** Uma linha por regra: erros, depois alertas, depois as oportunidades do Google. */
export function feedRuleRows(columns: OverviewColumn[]): FeedRuleRow[] {
  const summaries = columns.map((c) => (c.feed ? summarizeFeed(c.feed, false).rules : null));
  const rows = new Map<string, FeedRuleRow>();
  for (const rules of summaries) {
    for (const rule of rules ?? []) {
      if (!rows.has(rule.key)) {
        rows.set(rule.key, {
          key: rule.key,
          label: rule.label,
          severity: rule.severity,
          ...(rule.benchmark !== undefined ? { benchmark: rule.benchmark } : {}),
          cells: [],
        });
      }
    }
  }
  return [...rows.values()]
    .map((row) => ({
      ...row,
      cells: summaries.map((rules) => {
        const rule = rules?.find((r) => r.key === row.key);
        if (!rule) {
          return null;
        }
        return row.severity === 'opportunity'
          ? { count: rule.count, rate: rule.rate ?? null }
          : { count: rule.count };
      }),
    }))
    .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
}

// ---------------------------------------------------------------- catálogo

export interface CatalogTotals {
  checked: number;
  errors: number;
  warnings: number;
  affectedSkus: number;
  /** % das colunas de atributos de perfil preenchidas (null se a validação não tem perfil). */
  profileFill: number | null;
}

export function catalogTotals(report: CatalogQualityReport): CatalogTotals {
  const summary = summarizeQuality(report, false);
  return {
    checked: summary.checked,
    errors: summary.errors,
    warnings: summary.warnings,
    affectedSkus: summary.affectedSkus,
    profileFill: profileFillRate(report.profileCoverage),
  };
}

export interface CatalogRuleRow {
  key: string;
  label: string;
  /** Problemas da regra por coluna (erros e alertas); null sem validação. */
  cells: ({ errors: number; warnings: number } | null)[];
}

/** Uma linha por regra da validação do catálogo, na ordem do monitor. */
export function catalogRuleRows(columns: OverviewColumn[]): CatalogRuleRow[] {
  const summaries = columns.map((c) =>
    c.quality ? summarizeQuality(c.quality, false).rules : null,
  );
  const rows = new Map<string, CatalogRuleRow>();
  for (const rules of summaries) {
    for (const rule of rules ?? []) {
      if (!rows.has(rule.key)) {
        rows.set(rule.key, { key: rule.key, label: rule.label, cells: [] });
      }
    }
  }
  return [...rows.values()].map((row) => ({
    ...row,
    cells: summaries.map((rules) => {
      const rule = rules?.find((r) => r.key === row.key);
      return rule ? { errors: rule.errors, warnings: rule.warnings } : null;
    }),
  }));
}
