'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Search,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { GoogleRequirementIcon } from './google-requirement-icon';
import { MerchantFeedReferences } from './merchant-feed-references';
import { MerchantFeedSources } from './merchant-feed-sources';
import { ToggleButton, ToggleGroup } from '@/components/ui/toggle-group';
import { downloadCsv } from '@/lib/download-csv';
import {
  DEFAULT_FEED_FILTERS,
  feedIssuesToCsv,
  fieldsToCsv,
  fieldNote,
  fillRate,
  GOOGLE_REQUIREMENT_LEVELS,
  requirementLabel,
  SEVERITY_LABEL,
  requirementLevel,
  type GoogleRequirementLevel,
  filterFeedIssues,
  flattenIssues,
  groupIssuesByItem,
  summarizeFeed,
  type FeedFilters,
  type FeedItemIssues,
  type FeedRuleSummary,
  type FeedSeverityFilter,
} from '@/lib/merchant-feed';
import type { FeedFieldStats, FeedSeverity, MerchantFeedReport } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Linhas renderizadas por vez. */
export const FEED_PAGE_SIZE = 50;

const SEVERITIES: { key: FeedSeverityFilter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'error', label: 'Erros' },
  { key: 'warning', label: 'Alertas' },
  { key: 'opportunity', label: 'Oportunidades' },
];

const pct = (value: number) =>
  `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/** Ícone e cores de cada severidade: oportunidade em azul (informativo, não é problema). */
const SEVERITY_STYLE = {
  error: {
    Icon: XCircle,
    icon: 'text-alert',
    count: 'text-alert-dark',
    badge: 'bg-alert/10 text-alert-dark',
  },
  warning: {
    Icon: AlertTriangle,
    icon: 'text-warning-dark',
    count: 'text-warning-darkest',
    badge: 'bg-warning-lightest text-warning-darkest',
  },
  opportunity: {
    Icon: TrendingUp,
    icon: 'text-info-dark',
    count: 'text-info-darkest',
    badge: 'bg-info-lightest text-info-darkest',
  },
} as const;

export function SeverityBadge({ severity }: { severity: FeedSeverity }) {
  const { Icon, badge } = SEVERITY_STYLE[severity];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
        badge,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

/**
 * Vermelho: obrigatório incompleto; amarelo: "Depende" incompleto. Campo preenchido no Merchant
 * Center (marca) e opcional ficam neutros: vazio no arquivo não é pendência.
 */
function fieldTone(field: FeedFieldStats, rate: number): 'ok' | 'error' | 'warning' | 'neutral' {
  if (rate >= 100) {
    return 'ok';
  }
  if (field.requirement === 'required') {
    return 'error';
  }
  return requirementLevel(field.requirement) === 'dependent' ? 'warning' : 'neutral';
}

const TONE_BAR = {
  ok: 'bg-success',
  error: 'bg-alert',
  warning: 'bg-warning',
  neutral: 'bg-neutral-300',
} as const;

const TONE_TEXT = {
  ok: 'text-high-emphasis',
  error: 'text-alert-dark font-bold',
  warning: 'text-warning-darkest font-semibold',
  neutral: 'text-medium-emphasis',
} as const;

/** Legenda dos níveis de exigência, com os textos da especificação do Google. */
function RequirementLegend() {
  return (
    <ul
      className="mb-4 space-y-1.5 text-xs text-medium-emphasis"
      aria-label="Níveis de exigência do Google"
    >
      {(Object.keys(GOOGLE_REQUIREMENT_LEVELS) as GoogleRequirementLevel[]).map((level) => (
        <li key={level} className="flex items-start gap-1.5">
          <GoogleRequirementIcon level={level} className="mt-px h-4 w-4 shrink-0" />
          <span>
            <strong className="text-high-emphasis">{GOOGLE_REQUIREMENT_LEVELS[level].label}</strong>
            : {GOOGLE_REQUIREMENT_LEVELS[level].description}
          </span>
        </li>
      ))}
    </ul>
  );
}

function FieldsTable({ report }: { report: MerchantFeedReport }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-low-emphasis uppercase">
          <tr>
            <th scope="col" className="py-2 pr-3">
              Campo
            </th>
            <th scope="col" className="py-2 pr-3">
              Exigência
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              Presentes na tag
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              Preenchidos
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              Vazios/ausentes
            </th>
            <th scope="col" className="w-48 py-2">
              % preenchido
            </th>
          </tr>
        </thead>
        <tbody>
          {report.fields.map((field) => {
            const rate = fillRate(field, report.totalItems);
            const tone = fieldTone(field, rate);
            return (
              <tr key={field.tag} className="border-t border-neutral-75 align-top">
                <td className="py-2 pr-3">
                  <div className="font-mono text-xs font-semibold text-high-emphasis">
                    g:{field.tag}
                  </div>
                  {fieldNote(field) && (
                    <div className="mt-0.5 text-[11px] text-low-emphasis">{fieldNote(field)}</div>
                  )}
                  {field.topValue && field.distinctValues === 1 && report.totalItems > 1 && (
                    <div className="mt-0.5 text-[11px] text-low-emphasis">
                      mesmo valor em todos:{' '}
                      <span className="font-mono">{field.topValue.value}</span>
                    </div>
                  )}
                </td>
                <td className="py-2 pr-3 text-xs text-medium-emphasis">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <GoogleRequirementIcon level={requirementLevel(field.requirement)} />
                    {requirementLabel(field.requirement)}
                  </span>
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {field.present.toLocaleString('pt-BR')}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {field.filled.toLocaleString('pt-BR')}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {field.empty.toLocaleString('pt-BR')}
                </td>
                <td className="py-2">
                  <div className="flex items-center gap-2">
                    <div
                      className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-75"
                      aria-hidden="true"
                    >
                      <div
                        className={cn('h-full rounded-full', TONE_BAR[tone])}
                        style={{ width: `${rate}%` }}
                      />
                    </div>
                    <span className={cn('w-14 text-right text-xs tabular-nums', TONE_TEXT[tone])}>
                      {pct(rate)}
                    </span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-neutral-75">
            <td className="py-2 pr-3 font-semibold text-high-emphasis" colSpan={2}>
              Total de itens
            </td>
            <td className="py-2 pr-3 text-right font-semibold tabular-nums">
              {report.totalItems.toLocaleString('pt-BR')}
            </td>
            <td colSpan={3} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function RuleCard({
  rule,
  active,
  onClick,
}: {
  rule: FeedRuleSummary;
  active: boolean;
  onClick: () => void;
}) {
  const clean = rule.count === 0;
  const style = SEVERITY_STYLE[rule.severity];
  const isOpportunity = rule.severity === 'opportunity';
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      disabled={clean}
      title={rule.description}
      className={cn(
        'flex h-full flex-col rounded-lg border bg-surface p-3 text-left shadow-tiny transition-colors',
        active ? 'border-primary ring-2 ring-primary/30' : 'border-neutral-75',
        clean ? 'cursor-default opacity-70' : 'cursor-pointer hover:border-primary',
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-medium-emphasis">{rule.label}</span>
        {clean && !rule.skipped ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-label="sem problemas" />
        ) : (
          <style.Icon
            className={cn('h-4 w-4 shrink-0', style.icon)}
            aria-label={SEVERITY_LABEL[rule.severity]}
          />
        )}
      </span>
      <span className={cn('mt-1 text-2xl font-bold', clean ? 'text-low-emphasis' : style.count)}>
        {rule.skipped ? '—' : rule.count.toLocaleString('pt-BR')}
      </span>
      {isOpportunity && (
        <span className="text-[11px] text-medium-emphasis">
          {rule.skipped || rule.rate == null ? (
            'não medido nesta rodada'
          ) : (
            <>
              atual{' '}
              <strong
                className={cn(
                  'tabular-nums',
                  rule.rate >= (rule.benchmark ?? 0) ? 'text-success-dark' : style.count,
                )}
              >
                {pct(rule.rate)}
              </strong>{' '}
              · benchmark do Google {rule.benchmark}%
            </>
          )}
        </span>
      )}
      <span className="mt-auto pt-1 text-[11px] leading-snug text-low-emphasis">
        {rule.description}
      </span>
      <span className="mt-1 font-mono text-[10px] text-low-emphasis">
        {rule.fields.join(' · ')}
      </span>
    </button>
  );
}

function IssueRow({ item }: { item: FeedItemIssues }) {
  return (
    <tr className="border-t border-neutral-75 align-top">
      <td className="py-2.5 pr-3">
        <div className="font-medium text-high-emphasis">{item.title || item.id}</div>
        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-xs text-medium-emphasis hover:text-primary-dark hover:underline"
          >
            {item.id}
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        ) : (
          <span className="font-mono text-xs text-medium-emphasis">{item.id}</span>
        )}
        {!item.inStock && <span className="ml-2 text-xs text-low-emphasis">fora de estoque</span>}
      </td>
      <td className="py-2.5">
        <ul className="space-y-2">
          {item.problems.map((problem) => (
            <li key={problem.rule} className="flex items-start gap-2">
              <span className="w-28 shrink-0">
                <SeverityBadge severity={problem.severity} />
              </span>
              <div className="min-w-0">
                <div className="text-sm text-high-emphasis">{problem.ruleLabel}</div>
                {problem.detail && (
                  <div className="mt-0.5 text-xs break-all text-medium-emphasis">
                    {problem.detail}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </td>
    </tr>
  );
}

type FeedTab = 'analysis' | 'sources';

export function MerchantFeedPanel({ report }: { report: MerchantFeedReport }) {
  const [filters, setFilters] = useState<FeedFilters>(DEFAULT_FEED_FILTERS);
  const [visible, setVisible] = useState(FEED_PAGE_SIZE);
  const [tab, setTab] = useState<FeedTab>('analysis');

  const summary = useMemo(
    () => summarizeFeed(report, filters.onlyInStock),
    [report, filters.onlyInStock],
  );
  const allIssues = useMemo(() => flattenIssues(report), [report]);
  const issues = useMemo(() => filterFeedIssues(allIssues, filters), [allIssues, filters]);
  const items = useMemo(() => groupIssuesByItem(issues), [issues]);
  const activeRule = report.rules.find((r) => r.key === filters.rule);

  const update = (patch: Partial<FeedFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setVisible(FEED_PAGE_SIZE);
  };

  const share = (count: number) =>
    summary.totalItems > 0 ? `${pct((count / summary.totalItems) * 100)} do feed` : '';

  return (
    <div className="space-y-8">
      <section aria-label="Resumo do feed" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-medium-emphasis">Itens no feed</p>
          <p className="mt-1 text-2xl font-bold text-highlight">
            {report.totalItems.toLocaleString('pt-BR')}
          </p>
          <p className="mt-0.5 text-xs text-low-emphasis">
            {report.inStock.toLocaleString('pt-BR')} em estoque
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-medium-emphasis">Itens com erro</p>
          <p className="mt-1 text-2xl font-bold text-alert-dark">
            {summary.itemsWithErrors.toLocaleString('pt-BR')}
          </p>
          <p className="mt-0.5 text-xs text-low-emphasis">
            {share(summary.itemsWithErrors)} · reprovados ou limitados no Merchant Center
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-medium-emphasis">Erros · Alertas</p>
          <p className="mt-1 text-2xl font-bold">
            <span className="text-alert-dark">{summary.errors.toLocaleString('pt-BR')}</span>
            <span className="text-low-emphasis"> · </span>
            <span className="text-warning-darkest">{summary.warnings.toLocaleString('pt-BR')}</span>
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-medium-emphasis">Itens sem problema</p>
          <p className="mt-1 text-2xl font-bold text-success-dark">
            {summary.cleanItems.toLocaleString('pt-BR')}
          </p>
          <p className="mt-0.5 text-xs text-low-emphasis">{share(summary.cleanItems)}</p>
        </Card>
      </section>

      <Tabs value={tab} onValueChange={(value) => setTab(value as FeedTab)}>
        <TabsList aria-label="Seções do feed" className="mb-6">
          <TabsTrigger value="analysis" isActive={tab === 'analysis'} indicatorId="feed-tabs">
            Análise do feed
          </TabsTrigger>
          <TabsTrigger value="sources" isActive={tab === 'sources'} indicatorId="feed-tabs">
            Como o arquivo é montado
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sources">
          <MerchantFeedSources report={report} />
        </TabsContent>

        <TabsContent value="analysis" className="space-y-8">
          <section aria-labelledby="feed-fields-title" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="feed-fields-title" className="text-lg font-bold text-highlight">
                Preenchimento por campo
              </h2>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(fieldsToCsv(report), `feed-google-${report.operation}-campos.csv`)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-75 bg-surface px-3 py-1.5 text-xs font-medium text-high-emphasis shadow-tiny hover:bg-neutral-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Exportar CSV
              </button>
            </div>
            <Card>
              <RequirementLegend />
              <FieldsTable report={report} />
            </Card>
          </section>

          <section aria-labelledby="feed-rules-title" className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="feed-rules-title" className="text-lg font-bold text-highlight">
                Regras e oportunidades do Merchant Center
              </h2>
              {filters.rule && (
                <button
                  type="button"
                  onClick={() => update({ rule: null })}
                  className="text-xs font-medium text-primary-dark hover:underline"
                >
                  Mostrar todas as regras
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {summary.rules.map((rule) => (
                <RuleCard
                  key={rule.key}
                  rule={rule}
                  active={filters.rule === rule.key}
                  onClick={() => update({ rule: filters.rule === rule.key ? null : rule.key })}
                />
              ))}
            </div>
          </section>

          <section aria-labelledby="feed-issues-title" className="space-y-4">
            <h2 id="feed-issues-title" className="text-lg font-bold text-highlight">
              Itens com problema
            </h2>
            <Card>
              <div className="space-y-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <label className="relative block w-full lg:max-w-sm">
                    <span className="sr-only">Buscar itens</span>
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-low-emphasis"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={filters.query}
                      onChange={(e) => update({ query: e.target.value })}
                      placeholder="g:id, título ou detalhe"
                      className="w-full rounded-lg border border-neutral-75 bg-surface py-2 pr-9 pl-9 text-sm focus:border-primary focus:outline-none"
                    />
                    {filters.query && (
                      <button
                        type="button"
                        aria-label="Limpar busca"
                        onClick={() => update({ query: '' })}
                        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-low-emphasis hover:text-high-emphasis"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <ToggleGroup label="Filtrar por severidade">
                      {SEVERITIES.map(({ key, label }) => (
                        <ToggleButton
                          key={key}
                          size="sm"
                          pressed={filters.severity === key}
                          onClick={() => update({ severity: key })}
                        >
                          {label}
                        </ToggleButton>
                      ))}
                    </ToggleGroup>
                    <ToggleGroup label="Filtrar por estoque">
                      <ToggleButton
                        size="sm"
                        pressed={!filters.onlyInStock}
                        onClick={() => update({ onlyInStock: false })}
                      >
                        Feed todo
                      </ToggleButton>
                      <ToggleButton
                        size="sm"
                        pressed={filters.onlyInStock}
                        onClick={() => update({ onlyInStock: true })}
                      >
                        Só em estoque
                      </ToggleButton>
                    </ToggleGroup>
                    <button
                      type="button"
                      disabled={issues.length === 0}
                      onClick={() =>
                        downloadCsv(
                          feedIssuesToCsv(issues),
                          `feed-google-${report.operation}-problemas.csv`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-75 bg-surface px-3 py-1.5 text-xs font-medium text-high-emphasis shadow-tiny hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Exportar CSV
                    </button>
                  </div>
                </div>

                <p className="text-xs text-medium-emphasis" aria-live="polite">
                  {items.length.toLocaleString('pt-BR')} item(ns) ·{' '}
                  {issues.length.toLocaleString('pt-BR')} problema(s)
                  {activeRule && ` · ${activeRule.label}`} · erros primeiro, oportunidades por
                  último
                </p>

                {issues.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-neutral-75 p-6 text-center text-sm text-medium-emphasis">
                    Nenhum problema com esses filtros.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs text-low-emphasis uppercase">
                        <tr>
                          <th scope="col" className="py-2 pr-3">
                            Item
                          </th>
                          <th scope="col" className="py-2">
                            Problemas
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.slice(0, visible).map((item) => (
                          <IssueRow key={item.id} item={item} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {items.length > visible && (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => setVisible((v) => v + FEED_PAGE_SIZE)}
                      className="rounded-lg border border-neutral-75 bg-surface px-4 py-2 text-sm font-medium text-high-emphasis shadow-tiny hover:bg-neutral-50"
                    >
                      Mostrar mais ({(items.length - visible).toLocaleString('pt-BR')} restantes)
                    </button>
                  </div>
                )}
              </div>
            </Card>
          </section>
        </TabsContent>
      </Tabs>

      <MerchantFeedReferences />
    </div>
  );
}
