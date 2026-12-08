'use client';

import { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { AuthRequiredNotice } from '@/components/auth-guard';
import { useAuth } from '@/components/auth-context';
import { CatalogTable } from '@/components/catalog/catalog-table';
import { Card } from '@/components/ui/card';
import { summarizeCatalog } from '@/lib/catalog';
import { readCatalogSnapshot } from '@/lib/catalog-snapshot-client';
import { formatDateTime } from '@/lib/format';
import type { CatalogSnapshot } from '@/lib/types';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; snapshot: CatalogSnapshot | null };

function Kpi({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-medium-emphasis">{label}</p>
      <p className="mt-1 text-2xl font-bold text-highlight">{value.toLocaleString('pt-BR')}</p>
      {hint && <p className="mt-0.5 text-xs text-low-emphasis">{hint}</p>}
    </Card>
  );
}

/** Só busca o catálogo com alguém logado; sem login não há nada na página além do aviso. */
export function CatalogClient({ operation }: { operation: string }) {
  const { user, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    if (!uid) {
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    readCatalogSnapshot(operation)
      .then((snapshot) => !cancelled && setState({ status: 'loaded', snapshot }))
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
    return <AuthRequiredNotice action="ver o catálogo" />;
  }

  if (state.status === 'loading') {
    return (
      <p role="status" className="text-sm text-low-emphasis">
        Carregando catálogo…
      </p>
    );
  }

  if (state.status === 'error') {
    return (
      <p role="alert" className="rounded-lg bg-alert/10 p-4 text-sm text-alert-dark">
        Não foi possível carregar o catálogo. Tente recarregar a página.
      </p>
    );
  }

  const { snapshot } = state;
  if (!snapshot) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-75 p-6 text-center text-sm text-medium-emphasis">
        Ainda não há catálogo publicado. Ele é publicado pelo workflow <strong>PDP Catalog</strong>{' '}
        (<code>npm run catalog:ci</code>).
      </p>
    );
  }

  const isBaseline = snapshot.fetchedAt === snapshot.baselineAt;

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <p className="text-xs text-medium-emphasis sm:text-sm">
          Feed do SFCC ({snapshot.source.file.split('/').pop()}) · baixado em{' '}
          {formatDateTime(snapshot.fetchedAt)}
        </p>
        <div className="flex items-start gap-2.5 rounded-lg border border-neutral-75 bg-surface p-3 text-xs text-medium-emphasis shadow-tiny">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-dark" aria-hidden="true" />
          <p>
            O feed não traz data de lançamento. Um produto é <strong>novo</strong> quando aparece
            num download depois do primeiro, feito em {formatDateTime(snapshot.baselineAt)}.
            {isBaseline &&
              ' Este é o primeiro download, então ainda não há novos: a lista está ordenada pelo código mais alto, que costuma ser o cadastro mais recente.'}
          </p>
        </div>
      </div>

      <CatalogProducts snapshot={snapshot} />
    </div>
  );
}

function CatalogProducts({ snapshot }: { snapshot: CatalogSnapshot }) {
  const summary = summarizeCatalog(snapshot);
  return (
    <div className="space-y-8">
      <section aria-label="Resumo do catálogo" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="PDPs" value={summary.total} />
        <Kpi label="Disponíveis" value={summary.available} />
        <Kpi label="Kits" value={summary.bundles} />
        <Kpi label="Variações" value={summary.variants} />
        <Kpi
          label="Novos"
          value={summary.newProducts}
          hint={`desde ${formatDateTime(snapshot.baselineAt)}`}
        />
      </section>

      <section aria-labelledby="catalog-products-title" className="space-y-4">
        <h2 id="catalog-products-title" className="text-lg font-bold text-highlight">
          Produtos
        </h2>
        <Card>
          <CatalogTable snapshot={snapshot} />
        </Card>
      </section>
    </div>
  );
}
