'use client';

import { useEffect, useState } from 'react';
import { AuthRequiredNotice } from '@/components/auth-guard';
import { useAuth } from '@/components/auth-context';
import { MerchantFeedPanel } from '@/components/catalog/merchant-feed-panel';
import { formatDateTime } from '@/lib/format';
import { readMerchantFeedReport } from '@/lib/merchant-feed-client';
import type { MerchantFeedReport } from '@/lib/types';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; report: MerchantFeedReport | null };

function SourceLine({ report }: { report: MerchantFeedReport }) {
  return (
    <p className="text-xs text-medium-emphasis sm:text-sm">
      {report.source.file.split('/').pop()}
      {report.source.lastModified && <> · gerado em {formatDateTime(report.source.lastModified)}</>}
      {' · '}analisado em {formatDateTime(report.fetchedAt)}
    </p>
  );
}

/**
 * `localReport` só vem no `npm run dev`, quando existe ../reports/merchant-feed (rodada local do
 * `npm run merchant-feed`): mostra essa análise sem login e sem Firestore. Fora disso, a análise
 * publicada no Firestore, só com alguém logado.
 */
export function MerchantFeedClient({
  operation,
  localReport = null,
}: {
  operation: string;
  localReport?: MerchantFeedReport | null;
}) {
  if (localReport) {
    return (
      <div className="space-y-6">
        <p
          role="note"
          className="rounded-lg border border-warning bg-warning-lightest p-3 text-xs text-warning-darkest sm:text-sm"
        >
          <strong>Análise local</strong> (<code>npm run merchant-feed</code>, em
          reports/merchant-feed): só aparece no <code>npm run dev</code>. A versão publicada vem do
          Firestore.
        </p>
        <SourceLine report={localReport} />
        <MerchantFeedPanel report={localReport} />
      </div>
    );
  }
  return <MerchantFeedFromFirestore operation={operation} />;
}

/** Só busca a análise com alguém logado; sem login a página mostra só o aviso. */
function MerchantFeedFromFirestore({ operation }: { operation: string }) {
  const { user, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    if (!uid) {
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    readMerchantFeedReport(operation)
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
    return <AuthRequiredNotice action="ver a análise do feed do Google" />;
  }

  if (state.status === 'loading') {
    return (
      <p role="status" className="text-sm text-low-emphasis">
        Carregando análise do feed…
      </p>
    );
  }

  if (state.status === 'error') {
    return (
      <p role="alert" className="rounded-lg bg-alert/10 p-4 text-sm text-alert-dark">
        Não foi possível carregar a análise do feed. Tente recarregar a página.
      </p>
    );
  }

  const { report } = state;
  if (!report) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-75 p-6 text-center text-sm text-medium-emphasis">
        Ainda não há análise do feed publicada. Ela é publicada pelo workflow{' '}
        <strong>Google Merchant Feed</strong> (<code>npm run merchant-feed:ci</code>).
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <SourceLine report={report} />
      <MerchantFeedPanel report={report} />
    </div>
  );
}
