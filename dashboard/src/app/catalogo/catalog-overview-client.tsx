'use client';

import { useEffect, useState } from 'react';
import { AuthRequiredNotice } from '@/components/auth-guard';
import { useAuth } from '@/components/auth-context';
import {
  CatalogOverviewMatrix,
  FeedOverviewMatrix,
} from '@/components/catalog/catalog-overview-matrix';
import { Card } from '@/components/ui/card';
import { CATALOG_OPERATIONS } from '@/lib/catalog-operations';
import { overviewColumns, type OverviewReports } from '@/lib/catalog-overview';
import { readCatalogQuality } from '@/lib/catalog-quality-client';
import { readMerchantFeedSummary } from '@/lib/merchant-feed-client';

type Reports = Record<string, OverviewReports>;

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; reports: Reports; failed: string[] };

/**
 * Validação e análise do feed de todas as operações, em paralelo. Uma leitura que falha não
 * derruba as outras: aquela célula fica vazia e o nome dela vai em `failed` (ex.: "Feed Google
 * Avon BR"). Só quando todas falham é que a página mostra o erro.
 */
async function readAllReports(): Promise<{ reports: Reports; failed: string[] }> {
  const failed: string[] = [];
  const settle = async <T,>(read: Promise<T | null>, what: string): Promise<T | null> => {
    try {
      return await read;
    } catch (error) {
      console.error(error);
      failed.push(what);
      return null;
    }
  };
  const entries = await Promise.all(
    CATALOG_OPERATIONS.map(async (op) => {
      const [quality, feed] = await Promise.all([
        settle(readCatalogQuality(op.key), `Catálogo ${op.label}`),
        settle(readMerchantFeedSummary(op.key), `Feed Google ${op.label}`),
      ]);
      return [op.key, { quality, feed }] as const;
    }),
  );
  if (failed.length === CATALOG_OPERATIONS.length * 2) {
    throw new Error(`Nenhuma leitura do resumo deu certo: ${failed.join(', ')}`);
  }
  return { reports: Object.fromEntries(entries), failed };
}

/**
 * `localReports` só vem no `npm run dev`, quando há rodadas locais (`npm run catalog` /
 * `npm run merchant-feed`, em ../reports): a matriz usa essas, sem login. Fora disso, o
 * Firestore, só com alguém logado.
 */
export function CatalogOverviewClient({ localReports = null }: { localReports?: Reports | null }) {
  if (localReports) {
    return (
      <div className="space-y-4">
        <p
          role="note"
          className="rounded-lg border border-warning bg-warning-lightest p-3 text-xs text-warning-darkest sm:text-sm"
        >
          <strong>Rodadas locais</strong> (<code>npm run catalog</code> /{' '}
          <code>npm run merchant-feed</code>, em reports): só aparecem no <code>npm run dev</code>.
          A versão publicada vem do Firestore.
        </p>
        <OverviewSections reports={localReports} />
      </div>
    );
  }
  return <OverviewFromFirestore />;
}

function OverviewFromFirestore() {
  const { user, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    if (!uid) {
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    readAllReports()
      .then(({ reports, failed }) => !cancelled && setState({ status: 'loaded', reports, failed }))
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) {
          setState({ status: 'error' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  if (authLoading) {
    return (
      <p role="status" className="text-sm text-low-emphasis">
        Verificando autenticação…
      </p>
    );
  }

  if (!user) {
    return <AuthRequiredNotice action="ver o resumo do catálogo" />;
  }

  if (state.status === 'loading') {
    return (
      <p role="status" className="text-sm text-low-emphasis">
        Carregando operações…
      </p>
    );
  }

  if (state.status === 'error') {
    return (
      <p role="alert" className="rounded-lg bg-alert/10 p-4 text-sm text-alert-dark">
        Não foi possível carregar o resumo das operações. Tente recarregar a página.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {state.failed.length > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-warning bg-warning-lightest p-3 text-xs text-warning-darkest sm:text-sm"
        >
          Não foi possível carregar: {state.failed.join(', ')}. Essas células aparecem vazias; tente
          recarregar a página.
        </p>
      )}
      <OverviewSections reports={state.reports} />
    </div>
  );
}

/** Feed do Google em cima, catálogo do SFCC embaixo; uma coluna por operação em cada. */
function OverviewSections({ reports }: { reports: Reports }) {
  const columns = overviewColumns(reports);
  return (
    <div className="space-y-10">
      <section aria-labelledby="overview-feed-title" className="space-y-3">
        <h2 id="overview-feed-title" className="text-lg font-bold text-highlight">
          Feed Google
        </h2>
        <p className="text-xs text-medium-emphasis sm:text-sm">
          googleMerchantCenter.xml de cada operação: quanto cada tag está preenchida e quantos itens
          caem em cada regra do Merchant Center e em cada oportunidade do Google.
        </p>
        <Card className="p-0">
          <FeedOverviewMatrix columns={columns} />
        </Card>
      </section>
      <section aria-labelledby="overview-catalog-title" className="space-y-3">
        <h2 id="overview-catalog-title" className="text-lg font-bold text-highlight">
          Catálogo (SFCC)
        </h2>
        <p className="text-xs text-medium-emphasis sm:text-sm">
          catalog_export_retrofit.psv de cada operação: PDPs, atributos de perfil e os problemas de
          cada regra da validação.
        </p>
        <Card className="p-0">
          <CatalogOverviewMatrix columns={columns} />
        </Card>
      </section>
    </div>
  );
}
