'use client';

import { useEffect, useState } from 'react';
import { AuthRequiredNotice } from '@/components/auth-guard';
import { useAuth } from '@/components/auth-context';
import { CatalogQualityPanel } from '@/components/catalog/catalog-quality-panel';
import { ProfileCoveragePanel } from '@/components/catalog/profile-coverage-panel';
import { readCatalogQuality } from '@/lib/catalog-quality-client';
import { formatDateTime } from '@/lib/format';
import type { CatalogQualityReport } from '@/lib/types';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; report: CatalogQualityReport | null };

/** O mesmo documento alimenta duas abas: a validação e os atributos de perfil. */
export type CatalogQualityView = 'quality' | 'profile';

function ReportView({ report, view }: { report: CatalogQualityReport; view: CatalogQualityView }) {
  return (
    <div className="space-y-6">
      <p className="text-xs text-medium-emphasis sm:text-sm">
        Feed do SFCC ({report.source.file.split('/').pop()}) · validado em{' '}
        {formatDateTime(report.fetchedAt)}
      </p>
      <ReportBody report={report} view={view} />
    </div>
  );
}

function ReportBody({ report, view }: { report: CatalogQualityReport; view: CatalogQualityView }) {
  return view === 'quality' ? (
    <CatalogQualityPanel report={report} />
  ) : report.profileCoverage ? (
    <ProfileCoveragePanel coverage={report.profileCoverage} />
  ) : (
    <p className="rounded-lg border border-dashed border-neutral-75 p-6 text-center text-sm text-medium-emphasis">
      A validação publicada ainda não tem os atributos de perfil. Eles entram na próxima rodada do
      workflow <strong>PDP Catalog</strong>.
    </p>
  );
}

/**
 * `localReport` só vem no `npm run dev`, quando existe ../reports/catalog/<operação>.quality.json
 * (rodada local do `npm run catalog`): mostra essa validação sem login e sem Firestore. Fora
 * disso, a validação publicada no Firestore, só com alguém logado.
 */
export function CatalogQualityClient({
  operation,
  view = 'quality',
  localReport = null,
}: {
  operation: string;
  view?: CatalogQualityView;
  localReport?: CatalogQualityReport | null;
}) {
  if (localReport) {
    return (
      <div className="space-y-6">
        <p
          role="note"
          className="rounded-lg border border-warning bg-warning-lightest p-3 text-xs text-warning-darkest sm:text-sm"
        >
          <strong>Validação local</strong> (<code>npm run catalog</code>, em reports/catalog): só
          aparece no <code>npm run dev</code>. A versão publicada vem do Firestore.
        </p>
        <ReportView report={localReport} view={view} />
      </div>
    );
  }
  return <CatalogQualityFromFirestore operation={operation} view={view} />;
}

/** Só busca a validação com alguém logado; sem login não há nada na página além do aviso. */
function CatalogQualityFromFirestore({
  operation,
  view,
}: {
  operation: string;
  view: CatalogQualityView;
}) {
  const { user, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    if (!uid) {
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    readCatalogQuality(operation)
      .then((report) => !cancelled && setState({ status: 'loaded', report }))
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) {
          setState({ status: 'error' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [uid, operation]);

  if (authLoading) {
    return (
      <p role="status" className="text-sm text-low-emphasis">
        Verificando autenticação…
      </p>
    );
  }

  if (!user) {
    return (
      <AuthRequiredNotice
        action={view === 'quality' ? 'ver a qualidade do catálogo' : 'ver os atributos de perfil'}
      />
    );
  }

  if (state.status === 'loading') {
    return (
      <p role="status" className="text-sm text-low-emphasis">
        Carregando validação…
      </p>
    );
  }

  if (state.status === 'error') {
    return (
      <p role="alert" className="rounded-lg bg-alert/10 p-4 text-sm text-alert-dark">
        Não foi possível carregar a validação do catálogo. Tente recarregar a página.
      </p>
    );
  }

  const { report } = state;
  if (!report) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-75 p-6 text-center text-sm text-medium-emphasis">
        Ainda não há validação do catálogo publicada. Ela é publicada pelo workflow{' '}
        <strong>PDP Catalog</strong> (<code>npm run catalog:ci</code>).
      </p>
    );
  }

  return <ReportView report={report} view={view} />;
}
