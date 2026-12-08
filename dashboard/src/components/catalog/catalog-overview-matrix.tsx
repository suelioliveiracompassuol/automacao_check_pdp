import Link from 'next/link';
import type { ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { catalogHref, type CatalogSection } from '@/lib/catalog-operations';
import {
  catalogRuleRows,
  catalogTotals,
  columnName,
  feedFieldRows,
  feedRuleRows,
  feedTotals,
  type OverviewColumn,
} from '@/lib/catalog-overview';
import { formatDateTime } from '@/lib/format';
import { requirementLabel } from '@/lib/merchant-feed';
import { cn } from '@/lib/utils';
import { GoogleRequirementIcon } from './google-requirement-icon';
import { SeverityBadge } from './merchant-feed-panel';

const number = (n: number) => n.toLocaleString('pt-BR');
/** Truncado, não arredondado: 99,97% aparece 99,9%, para "100%" só quando nada falta. */
export const percent = (n: number) =>
  `${(Math.floor(n * 10) / 10).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;

const TONE = {
  ok: 'text-success',
  warning: 'text-warning-darkest',
  error: 'text-alert-dark',
  neutral: 'text-high-emphasis',
} as const;
type Tone = keyof typeof TONE;

/** % preenchido de algo obrigatório: 100% verde, a partir de 90% amarelo, abaixo vermelho. */
const fillTone = (rate: number): Tone => (rate >= 100 ? 'ok' : rate >= 90 ? 'warning' : 'error');

/** Contagem de problemas: zero verde, acima disso na cor da severidade. */
const countTone = (count: number, severity: 'error' | 'warning'): Tone =>
  count === 0 ? 'ok' : severity;

/** Conteúdo de uma célula; null mostra "—". */
interface Cell {
  text: string;
  tone?: Tone;
  /** Ícone de ok antes do número (zero problemas). */
  check?: boolean;
  hint?: string;
}

interface MatrixRow {
  key: string;
  /** Nome do item, também usado no rótulo acessível de cada célula. */
  label: string;
  header?: ReactNode;
  /** Página da operação para onde cada célula leva. */
  section: CatalogSection;
  cells: (Cell | null)[];
}

interface MatrixGroup {
  title: string;
  rows: MatrixRow[];
}

const STICKY = 'sticky left-0 z-10 bg-surface';

function Matrix({
  caption,
  columns,
  section,
  fetchedAt,
  groups,
}: {
  caption: string;
  columns: OverviewColumn[];
  /** Página que o cabeçalho de cada coluna abre. */
  section: CatalogSection;
  fetchedAt: (column: OverviewColumn) => string | undefined;
  groups: MatrixGroup[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-neutral-75 align-bottom">
            <th
              scope="col"
              className={cn(
                STICKY,
                'px-3 py-2 text-left text-xs font-semibold text-medium-emphasis',
              )}
            >
              Item
            </th>
            {columns.map((column) => {
              const date = fetchedAt(column);
              return (
                <th
                  key={columnKey(column)}
                  scope="col"
                  className="min-w-28 px-3 py-2 text-right text-xs font-semibold whitespace-nowrap"
                >
                  <Link
                    href={catalogHref(column.operation, section)}
                    className="text-highlight hover:underline"
                  >
                    {column.operation.label}
                  </Link>
                  {date && (
                    <span className="block font-normal text-low-emphasis">
                      {formatDateTime(date)}
                    </span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group.title}>
            <tr className="border-b border-neutral-75 bg-neutral-50">
              <th
                scope="colgroup"
                colSpan={columns.length + 1}
                className="px-3 py-1.5 text-left text-xs font-bold tracking-wide text-highlight uppercase"
              >
                {group.title}
              </th>
            </tr>
            {group.rows.map((row) => (
              <tr key={row.key} className="border-b border-neutral-50 last:border-0">
                <th
                  scope="row"
                  className={cn(STICKY, 'px-3 py-2 text-left font-normal text-high-emphasis')}
                >
                  {row.header ?? row.label}
                </th>
                {row.cells.map((cell, i) => {
                  const column = columns[i];
                  return (
                    <td
                      key={columnKey(column)}
                      className="px-3 py-2 text-right whitespace-nowrap tabular-nums"
                    >
                      {cell ? (
                        <>
                          <Link
                            href={catalogHref(column.operation, row.section)}
                            aria-label={`${row.label} em ${columnName(column)}: ${cell.text}`}
                            className={cn(
                              'inline-flex items-center gap-1 rounded hover:underline',
                              TONE[cell.tone ?? 'neutral'],
                              cell.tone && cell.tone !== 'neutral' && 'font-semibold',
                            )}
                          >
                            {cell.check && (
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {cell.text}
                          </Link>
                          {cell.hint && (
                            <span className="block text-[11px] text-low-emphasis">{cell.hint}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-low-emphasis">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

const columnKey = (column: OverviewColumn) => column.operation.key;

const plain = (n: number): Cell => ({ text: number(n) });
const problems = (n: number, severity: 'error' | 'warning'): Cell => ({
  text: number(n),
  tone: countTone(n, severity),
  check: n === 0,
});

function NoData({ what }: { what: string }) {
  return (
    <p className="p-6 text-center text-sm text-medium-emphasis">
      Nenhuma operação tem {what} publicada ainda.
    </p>
  );
}

/**
 * Feed do Google por operação: totais, % preenchido de cada tag (na ordem de exigência do
 * Google) e os itens de cada regra. Cada célula abre o Feed Google da operação.
 */
export function FeedOverviewMatrix({ columns }: { columns: OverviewColumn[] }) {
  if (!columns.some((c) => c.feed)) {
    return <NoData what="análise do feed" />;
  }
  const totals = columns.map((c) => (c.feed ? feedTotals(c.feed) : null));
  const total = (
    label: string,
    cell: (t: NonNullable<(typeof totals)[number]>) => Cell,
  ): MatrixRow => ({
    key: label,
    label,
    section: 'merchantFeed',
    cells: totals.map((t) => (t ? cell(t) : null)),
  });
  const groups: MatrixGroup[] = [
    {
      title: 'Resumo',
      rows: [
        total('Itens', (t) => plain(t.totalItems)),
        total('Em estoque', (t) => plain(t.inStock)),
        total('Tags obrigatórias preenchidas', (t) =>
          t.requiredFill === null
            ? { text: '—' }
            : {
                text: percent(t.requiredFill),
                tone: fillTone(t.requiredFill),
                hint: `${t.requiredComplete}/${t.requiredTotal} completas`,
              },
        ),
        total('Itens com erro', (t) => problems(t.itemsWithErrors, 'error')),
        total('Itens sem problema', (t) => plain(t.cleanItems)),
        total('Erros', (t) => problems(t.errors, 'error')),
        total('Alertas', (t) => problems(t.warnings, 'warning')),
      ],
    },
    {
      title: 'Preenchimento por tag',
      rows: feedFieldRows(columns).map((row) => ({
        key: row.tag,
        label: `g:${row.tag}`,
        header: (
          <span className="flex items-center gap-2">
            <GoogleRequirementIcon level={row.level} className="h-3.5 w-3.5 shrink-0" />
            <code className="text-xs">g:{row.tag}</code>
            <span className="text-[11px] text-low-emphasis">
              {row.requirement === 'merchantCenter'
                ? 'Obrigatório · pode ser preenchida no Merchant Center'
                : requirementLabel(row.requirement)}
            </span>
          </span>
        ),
        section: 'merchantFeed',
        cells: row.cells.map((cell) =>
          cell
            ? {
                text: percent(cell.rate),
                // Só o que é obrigatório no arquivo tem cor; o resto é informação.
                tone: row.requirement === 'required' ? fillTone(cell.rate) : 'neutral',
                hint:
                  cell.filled < cell.total
                    ? `faltam ${number(cell.total - cell.filled)}`
                    : undefined,
              }
            : null,
        ),
      })),
    },
    {
      title: 'Regras do Merchant Center e oportunidades',
      rows: feedRuleRows(columns).map((row) => ({
        key: row.key,
        label: row.label,
        header: (
          <span className="flex items-center gap-2">
            <SeverityBadge severity={row.severity} />
            <span>{row.label}</span>
            {row.benchmark !== undefined && (
              <span className="text-[11px] text-low-emphasis">meta {row.benchmark}%</span>
            )}
          </span>
        ),
        section: 'merchantFeed',
        cells: row.cells.map((cell): Cell | null => {
          if (!cell) {
            return null;
          }
          if (row.severity !== 'opportunity') {
            return problems(cell.count, row.severity);
          }
          if (cell.rate === null || cell.rate === undefined) {
            return { text: 'não medido' };
          }
          return {
            text: percent(cell.rate),
            tone: row.benchmark !== undefined && cell.rate >= row.benchmark ? 'ok' : 'warning',
            hint: `${number(cell.count)} abaixo`,
          };
        }),
      })),
    },
  ];
  return (
    <Matrix
      caption="Feed do Google por operação"
      columns={columns}
      section="merchantFeed"
      fetchedAt={(c) => c.feed?.fetchedAt}
      groups={groups}
    />
  );
}

/**
 * Catálogo do SFCC por operação: PDPs, % de atributos de perfil e os problemas de cada regra da
 * validação. Cada célula abre a página da operação de onde o número vem.
 */
export function CatalogOverviewMatrix({ columns }: { columns: OverviewColumn[] }) {
  if (!columns.some((c) => c.quality)) {
    return <NoData what="validação do catálogo" />;
  }
  const totals = columns.map((c) => (c.quality ? catalogTotals(c.quality) : null));
  const total = (
    label: string,
    section: CatalogSection,
    cell: (t: NonNullable<(typeof totals)[number]>) => Cell | null,
  ): MatrixRow => ({
    key: label,
    label,
    section,
    cells: totals.map((t) => (t ? cell(t) : null)),
  });
  const groups: MatrixGroup[] = [
    {
      title: 'Resumo',
      rows: [
        total('PDPs', 'products', (t) => plain(t.checked)),
        total('Atributos de perfil preenchidos', 'profile', (t) =>
          t.profileFill === null
            ? null
            : { text: percent(t.profileFill), tone: fillTone(t.profileFill) },
        ),
        total('SKUs com problema', 'quality', (t) => problems(t.affectedSkus, 'error')),
        total('Erros', 'quality', (t) => problems(t.errors, 'error')),
        total('Alertas', 'quality', (t) => problems(t.warnings, 'warning')),
      ],
    },
    {
      title: 'Regras da validação',
      rows: catalogRuleRows(columns).map((row) => ({
        key: row.key,
        label: row.label,
        section: 'quality',
        cells: row.cells.map((cell): Cell | null => {
          if (!cell) {
            return null;
          }
          const n = cell.errors + cell.warnings;
          return {
            text: number(n),
            tone: n === 0 ? 'ok' : cell.errors > 0 ? 'error' : 'warning',
            check: n === 0,
            hint:
              cell.errors > 0 && cell.warnings > 0
                ? `${number(cell.errors)} erros · ${number(cell.warnings)} alertas`
                : undefined,
          };
        }),
      })),
    },
  ];
  return (
    <Matrix
      caption="Catálogo do SFCC por operação"
      columns={columns}
      section="quality"
      fetchedAt={(c) => c.quality?.fetchedAt}
      groups={groups}
    />
  );
}
