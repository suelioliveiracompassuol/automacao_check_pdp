import { redirect } from 'next/navigation';
import { catalogHref, DEFAULT_CATALOG_OPERATION } from '@/lib/catalog-operations';

/** Endereço de antes das operações (só Natura BR): leva para a mesma seção da operação padrão. */
export default function LegacyCatalogPage() {
  redirect(catalogHref(DEFAULT_CATALOG_OPERATION, 'merchantFeed'));
}
