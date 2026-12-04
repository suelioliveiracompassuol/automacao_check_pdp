import { PackageSearch } from 'lucide-react';
import { AuthLogin } from '@/components/auth-login';
import { CatalogNav } from '@/components/catalog/catalog-nav';
import { CatalogClient } from './catalog-client';

export const metadata = {
  title: 'Catálogo',
};

/** Por enquanto só Natura BR; os outros países entram com o feed de cada site no monitor. */
const OPERATION = 'natura-BR';

/**
 * Restrita a quem tem login, como a qualidade do catálogo. Os produtos não entram no export
 * estático (o repositório e o Pages são públicos): o cliente os lê do Firestore depois do
 * login (ver `catalog-snapshot-client.ts`).
 */
export default function CatalogPage() {
  return (
    <div className="space-y-8 animate-fade-in-up pb-12">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-wash text-primary-dark">
              <PackageSearch className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-highlight sm:text-3xl">
              Catálogo Natura BR
            </h1>
          </div>
          <AuthLogin />
        </div>

        <div className="mt-4">
          <CatalogNav active="products" />
        </div>
      </div>

      <CatalogClient operation={OPERATION} />
    </div>
  );
}
