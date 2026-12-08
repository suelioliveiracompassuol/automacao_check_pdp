import { PackageSearch } from 'lucide-react';
import { AuthLogin } from '@/components/auth-login';
import { CatalogNav } from '@/components/catalog/catalog-nav';
import { CatalogClient } from './catalog-client';
import {
  catalogStaticParams,
  resolveCatalogOperation,
  type CatalogRouteProps,
} from '@/lib/catalog-operations';

export const metadata = {
  title: 'Catálogo',
};

export function generateStaticParams() {
  return catalogStaticParams();
}

/**
 * Restrita a quem tem login, como a qualidade do catálogo. Os produtos não entram no export
 * estático (o repositório e o Pages são públicos): o cliente os lê do Firestore depois do
 * login (ver `catalog-snapshot-client.ts`).
 */
export default async function CatalogPage({ params }: CatalogRouteProps) {
  const operation = await resolveCatalogOperation(params);
  return (
    <div className="space-y-8 animate-fade-in-up pb-12">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-wash text-primary-dark">
              <PackageSearch className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-highlight sm:text-3xl">
              Catálogo {operation.label}
            </h1>
          </div>
          <AuthLogin />
        </div>

        <div className="mt-4">
          <CatalogNav operation={operation} active="products" />
        </div>
      </div>

      <CatalogClient operation={operation.key} />
    </div>
  );
}
