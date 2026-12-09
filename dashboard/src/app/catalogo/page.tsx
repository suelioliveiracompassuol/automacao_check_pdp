import { Info, PackageSearch } from 'lucide-react';
import { AuthLogin } from '@/components/auth-login';
import { CatalogNav } from '@/components/catalog/catalog-nav';
import { CATALOG_OPERATIONS } from '@/lib/catalog-operations';
import { readLocalCatalogQuality } from '@/lib/catalog-quality-local';
import { readLocalMerchantFeedReport } from '@/lib/merchant-feed-local';
import { CatalogOverviewClient } from './catalog-overview-client';

export const metadata = {
  title: 'Catálogo',
};

/** Rodadas locais (só no `npm run dev`); null quando nenhuma operação tem. */
function readLocalReports() {
  const entries = CATALOG_OPERATIONS.map((op) => {
    const quality = readLocalCatalogQuality(op.key);
    const feed = readLocalMerchantFeedReport(op.key);
    return [op.key, { quality, feed }] as const;
  });
  return entries.some(([, r]) => r.quality || r.feed) ? Object.fromEntries(entries) : null;
}

/**
 * Visão geral das operações: o que está preenchido e quantos problemas há no catálogo e no feed
 * do Google de cada uma, com links para as páginas da operação. Como as demais páginas do
 * catálogo, os dados vêm do Firestore depois do login.
 */
export default function CatalogOverviewPage() {
  return (
    <div className="space-y-8 animate-fade-in-up pb-12">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-wash text-primary-dark">
              <PackageSearch className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-highlight sm:text-3xl">
              Catálogo
            </h1>
          </div>
          <AuthLogin />
        </div>

        <div className="mt-4">
          <CatalogNav />
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-neutral-75 bg-surface p-3 text-xs text-medium-emphasis shadow-tiny">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-dark" aria-hidden="true" />
          <p>
            Uma coluna por operação e uma linha por item. <strong>Feed Google</strong>: o
            preenchimento de cada tag e os itens de cada regra do Merchant Center.{' '}
            <strong>Catálogo</strong>: PDPs, atributos de perfil e os problemas de cada regra da
            validação. Cada número abre a página de onde ele vem.
          </p>
        </div>
      </div>

      <CatalogOverviewClient localReports={readLocalReports()} />
    </div>
  );
}
