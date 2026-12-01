'use client';

import type { CheckResult } from '@/lib/types';
import { StatusBadge } from './status-badge';
import { groupFeaturesByCategory } from '@/lib/feature-groups';
import { summarizeFeatures } from '@/lib/report';
import { cn, getScreenshotUrl } from '@/lib/utils';
import { Image as ImageIcon } from 'lucide-react';
import { useState } from 'react';
import { ImageZoomDialog } from './image-zoom-dialog';

interface FeatureTableProps {
  features: CheckResult[];
  runId: string;
  pageScreenshot?: string;
  /** featureKey → reference image URL; when set, the table gets an "Imagem de referência" column */
  featureRefs?: Record<string, string>;
}

/** Resumo discreto ao lado do título da categoria; falhas em vermelho para achar o problema rápido. */
function GroupCounts({ features }: { features: CheckResult[] }) {
  const { passed, failed } = summarizeFeatures(features);
  const na = features.filter((f) => f.status === 'na').length;
  return (
    <span className="ml-2 text-[11px] font-normal text-low-emphasis">
      {features.length} · {passed} ok
      {failed > 0 && (
        <span className="font-semibold text-alert-dark">
          {' '}
          · {failed} {failed === 1 ? 'falha' : 'falhas'}
        </span>
      )}
      {na > 0 && ` · ${na} N/A`}
    </span>
  );
}

/**
 * Falha nova (não falhava no run anterior do SKU) ou desde quando persiste. As novas são as que
 * mais merecem olhar humano: regressão do produto ou check quebrado.
 */
export function FailureAge({ feature }: { feature: CheckResult }) {
  if (feature.newFailure) {
    return (
      <span
        className="mt-1 block w-fit rounded-full bg-alert-dark px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-white"
        title="Não falhava no run anterior deste SKU: vale conferir"
      >
        Nova
      </span>
    );
  }
  if (feature.newFailure === false && feature.failingSince) {
    const since = new Date(feature.failingSince);
    if (!Number.isNaN(since.getTime())) {
      return (
        <span
          className="mt-1 block whitespace-nowrap text-[10px] text-low-emphasis"
          title="Primeira execução em que este check falhou para este SKU. Pode ser posterior à data citada na mensagem (ex.: início da divergência de nota, que só vira falha depois da carência)."
        >
          falhando desde{' '}
          {since.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            timeZone: 'America/Sao_Paulo',
          })}
        </span>
      );
    }
  }
  return null;
}

export function FeatureTable({ features, runId, pageScreenshot, featureRefs }: FeatureTableProps) {
  const [selectedScreenshot, setSelectedScreenshot] = useState<{
    src: string;
    title: string;
  } | null>(null);

  if (features.length === 0) {
    return null;
  }

  const { passed, failed, total, percentage } = summarizeFeatures(features);
  const style = (f: CheckResult) =>
    cn(
      'border-t border-neutral-50 transition-colors',
      f.status === 'fail' && 'bg-alert-lightest/60 hover:bg-alert-lightest/50',
      f.status === 'pass' && 'hover:bg-neutral-50/80',
      f.status === 'warning' && 'bg-warning-lightest/40 hover:bg-warning-lightest/60',
      f.status === 'error' && 'bg-primary-wash/60 hover:bg-primary-wash',
      // Muted via background, not opacity, so text keeps AA contrast
      (f.status === 'na' || f.status === 'disabled') && 'bg-neutral-50/60 text-low-emphasis',
    );
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 px-1">
        <span className="text-xs font-medium text-medium-emphasis whitespace-nowrap">
          {passed}/{total} verificações
        </span>
        {/* Track turns red when something failed, so the unfilled share reads as failures */}
        <div
          className={cn(
            'flex-1 h-1.5 rounded-full overflow-hidden',
            failed > 0 ? 'bg-alert-light' : 'bg-neutral-75',
          )}
        >
          <div
            className="h-full rounded-full bg-linear-to-r from-success-light to-success transition-all duration-500"
            style={{ width: `${percentage}%` }}
            role="progressbar"
            aria-valuenow={percentage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Verificações aprovadas"
          />
        </div>
        <span
          className={cn(
            'text-xs font-bold whitespace-nowrap',
            failed > 0 ? 'text-alert-dark' : 'text-success-dark',
          )}
        >
          {percentage}%
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-neutral-75">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-neutral-50/80 text-left">
              <th className="py-2.5 px-3 font-semibold text-medium-emphasis text-xs uppercase tracking-wide w-24 max-sm:w-auto max-sm:px-2">
                Status
              </th>
              <th className="py-2.5 px-3 font-semibold text-medium-emphasis text-xs uppercase tracking-wide">
                Feature
              </th>
              {/* Celular: os detalhes vão para baixo do nome da feature */}
              <th className="py-2.5 px-3 font-semibold text-medium-emphasis text-xs uppercase tracking-wide max-sm:hidden">
                Detalhes
              </th>
              {featureRefs && (
                <th className="py-2.5 px-3 font-semibold text-medium-emphasis text-xs uppercase tracking-wide w-32 max-sm:w-18 max-sm:px-1.5 max-sm:text-[10px] max-sm:tracking-normal">
                  Imagem de referência
                </th>
              )}
            </tr>
          </thead>
          {groupFeaturesByCategory(features).map((group) => (
            <tbody key={group.title}>
              <tr className="border-t border-neutral-75 bg-neutral-50/50">
                <th
                  scope="colgroup"
                  colSpan={featureRefs ? 4 : 3}
                  className="py-1.5 px-3 text-left"
                >
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-low-emphasis">
                    {group.title}
                  </span>
                  <GroupCounts features={group.features} />
                </th>
              </tr>
              {group.features.map((f, i) => (
                <tr key={`${f.featureKey}-${i}`} className={cn(style(f))}>
                  <td className="py-2 px-3 max-sm:px-2">
                    <StatusBadge status={f.status} />
                    <FailureAge feature={f} />
                  </td>
                  <td className="py-2 px-3 font-medium text-high-emphasis text-xs">
                    {f.feature}
                    <span className="mt-1 block font-normal text-medium-emphasis leading-relaxed wrap-anywhere sm:hidden">
                      {f.message}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-medium-emphasis max-w-md text-xs leading-relaxed max-sm:hidden">
                    {f.message}
                  </td>
                  {featureRefs && (
                    <td className="py-1.5 px-3 max-sm:px-1.5">
                      {featureRefs[f.featureKey] ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedScreenshot({
                              src: featureRefs[f.featureKey],
                              title: `Imagem de referência — ${f.feature}`,
                            })
                          }
                          className="block rounded border border-neutral-75 bg-white p-0.5 hover:border-primary transition-colors cursor-zoom-in"
                          aria-label={`Ver imagem de referência: ${f.feature}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- static export, no image optimizer */}
                          <img
                            src={featureRefs[f.featureKey]}
                            alt=""
                            loading="lazy"
                            className="h-8 max-w-28 object-contain max-sm:max-w-full"
                          />
                        </button>
                      ) : (
                        <span
                          className="text-low-emphasis text-xs"
                          aria-label="Sem imagem de referência"
                        >
                          —
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      {/* Page screenshot link */}
      {pageScreenshot && (
        <button
          type="button"
          onClick={() =>
            setSelectedScreenshot({
              src: getScreenshotUrl(runId, pageScreenshot),
              title: 'Screenshot da página completa',
            })
          }
          className="flex items-center gap-2 text-xs font-medium text-primary-darkest bg-primary-wash hover:bg-primary-lightest px-3 py-2 rounded-lg transition-colors cursor-pointer mt-2"
        >
          <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
          Ver screenshot da página completa
        </button>
      )}

      <ImageZoomDialog
        src={selectedScreenshot?.src ?? null}
        title={selectedScreenshot?.title ?? ''}
        onClose={() => setSelectedScreenshot(null)}
      />
    </div>
  );
}
