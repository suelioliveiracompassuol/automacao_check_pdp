import { Info, ShoppingBag } from 'lucide-react';
import { AuthLogin } from '@/components/auth-login';
import { CatalogNav } from '@/components/catalog/catalog-nav';
import { readLocalMerchantFeedReport } from '@/lib/merchant-feed-local';
import { MerchantFeedClient } from './merchant-feed-client';
import {
  catalogStaticParams,
  resolveCatalogOperation,
  type CatalogRouteProps,
} from '@/lib/catalog-operations';

export const metadata = {
  title: 'Feed do Google Merchant Center',
};

export function generateStaticParams() {
  return catalogStaticParams();
}

/**
 * Restrita a quem tem login. Os dados não entram no export estático: o cliente os lê do
 * Firestore depois do login (ver `merchant-feed-client.ts`). Exceção: no `npm run dev`, uma
 * análise local (`npm run merchant-feed`) aparece direto, sem login.
 */
export default async function MerchantFeedPage({ params }: CatalogRouteProps) {
  const operation = await resolveCatalogOperation(params);
  return (
    <div className="space-y-8 animate-fade-in-up pb-12">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-wash text-primary-dark">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-highlight sm:text-3xl">
              Feed do Google {operation.label}
            </h1>
          </div>
          <AuthLogin />
        </div>

        <div className="mt-4">
          <CatalogNav operation={operation} active="merchantFeed" />
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-neutral-75 bg-surface p-3 text-xs text-medium-emphasis shadow-tiny">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-dark" aria-hidden="true" />
          <p>
            Análise do arquivo que o SFCC gera para o <strong>Google Merchant Center</strong>{' '}
            (googleMerchantCenter.xml), feita <strong>só com o próprio feed</strong>: quanto cada
            campo está preenchido e o que o Merchant Center reprova ou limita. <strong>Erro</strong>{' '}
            é o que impede ou limita a publicação do item; <strong>alerta</strong> prejudica o
            anúncio ou pede conferência.
          </p>
        </div>
      </div>

      <MerchantFeedClient
        operation={operation.key}
        localReport={readLocalMerchantFeedReport(operation.key)}
      />
    </div>
  );
}
