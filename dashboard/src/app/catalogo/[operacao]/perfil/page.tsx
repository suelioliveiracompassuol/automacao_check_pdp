import { Info, UserRound } from 'lucide-react';
import { AuthLogin } from '@/components/auth-login';
import { CatalogNav } from '@/components/catalog/catalog-nav';
import { readLocalCatalogQuality } from '@/lib/catalog-quality-local';
import { CatalogQualityClient } from '../qualidade/catalog-quality-client';
import {
  catalogStaticParams,
  resolveCatalogOperation,
  type CatalogRouteProps,
} from '@/lib/catalog-operations';

export const metadata = {
  title: 'Atributos de perfil no catálogo',
};

export function generateStaticParams() {
  return catalogStaticParams();
}

/**
 * Restrita a quem tem login. Os dados vêm do mesmo documento da validação do catálogo
 * (`catalogQuality/<operação>`, campo `profileCoverage`), lido do Firestore depois do login.
 */
export default async function CatalogProfilePage({ params }: CatalogRouteProps) {
  const operation = await resolveCatalogOperation(params);
  return (
    <div className="space-y-8 animate-fade-in-up pb-12">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-wash text-primary-dark">
              <UserRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-highlight sm:text-3xl">
              Atributos de perfil no catálogo {operation.label}
            </h1>
          </div>
          <AuthLogin />
        </div>

        <div className="mt-4">
          <CatalogNav operation={operation} active="profile" />
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-neutral-75 bg-surface p-3 text-xs text-medium-emphasis shadow-tiny">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-dark" aria-hidden="true" />
          <p>
            Cada pergunta do bloco <strong>“sobre você (opcional)”</strong>, que vai para o perfil
            do cliente no Salesforce, com o <strong>campo do cadastro de produto</strong> sugerido
            para combinar a resposta com um produto: quais valores o campo tem e quantos produtos
            estão <strong>vazios</strong>. Só entram os produtos disponíveis da categoria da
            pergunta (cabelo → produtos de cabelos).
          </p>
        </div>
      </div>

      <CatalogQualityClient
        operation={operation.key}
        view="profile"
        localReport={readLocalCatalogQuality(operation.key)}
      />
    </div>
  );
}
