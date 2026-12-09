import { notFound } from 'next/navigation';

/**
 * Operações com catálogo e feed do Google no monitor (`CATALOG_SOURCES` em src/catalog/sfcc.ts e
 * `MERCHANT_FEED_SOURCES` em src/merchantFeed/index.ts). Cada uma vira um segmento da rota
 * (`/catalogo/<slug>/...`); para incluir outra, acrescente aqui e no monitor.
 */
export interface CatalogOperation {
  /** vendor-COUNTRY, como no monitor e nos documentos do Firestore (ex.: natura-BR). */
  key: string;
  /** Segmento da rota (ex.: natura-br). */
  slug: string;
  /** Nome na tela (ex.: Natura BR). */
  label: string;
}

export const CATALOG_OPERATIONS: CatalogOperation[] = [
  { key: 'natura-BR', slug: 'natura-br', label: 'Natura BR' },
  { key: 'avon-BR', slug: 'avon-br', label: 'Avon BR' },
];

/** Para onde /catalogo leva. */
export const DEFAULT_CATALOG_OPERATION = CATALOG_OPERATIONS[0];

export type CatalogSection = 'products' | 'quality' | 'profile' | 'merchantFeed';

const SECTION_PATH: Record<CatalogSection, string> = {
  products: '',
  quality: '/qualidade',
  profile: '/perfil',
  merchantFeed: '/feed-google',
};

/** Matriz com todas as operações. */
export const CATALOG_OVERVIEW_HREF = '/catalogo';

export function catalogHref(operation: CatalogOperation, section: CatalogSection): string {
  return `/catalogo/${operation.slug}${SECTION_PATH[section]}`;
}

export function catalogOperationBySlug(slug: string): CatalogOperation | undefined {
  return CATALOG_OPERATIONS.find((op) => op.slug === slug);
}

/** Uma página estática por operação (export estático). */
export function catalogStaticParams(): { operacao: string }[] {
  return CATALOG_OPERATIONS.map((op) => ({ operacao: op.slug }));
}

export interface CatalogRouteProps {
  params: Promise<{ operacao: string }>;
}

/** Operação do segmento da rota; 404 se não existir. */
export async function resolveCatalogOperation(
  params: CatalogRouteProps['params'],
): Promise<CatalogOperation> {
  const { operacao } = await params;
  const operation = catalogOperationBySlug(operacao);
  if (!operation) {
    notFound();
  }
  return operation;
}
