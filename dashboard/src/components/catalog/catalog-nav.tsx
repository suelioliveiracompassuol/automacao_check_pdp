import Link from 'next/link';
import {
  CATALOG_OPERATIONS,
  CATALOG_OVERVIEW_HREF,
  catalogHref,
  type CatalogOperation,
  type CatalogSection,
} from '@/lib/catalog-operations';
import { cn } from '@/lib/utils';

const SECTIONS: { key: CatalogSection; label: string }[] = [
  { key: 'products', label: 'Produtos' },
  { key: 'quality', label: 'Qualidade' },
  { key: 'profile', label: 'Atributos de perfil' },
  { key: 'merchantFeed', label: 'Feed Google' },
];

const GROUP =
  'inline-flex w-fit items-center gap-1 rounded-full border border-neutral-75 bg-surface p-1 shadow-tiny';

function pillClass(active: boolean) {
  return cn(
    'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
    active ? 'bg-highlight font-bold text-white' : 'text-medium-emphasis hover:text-high-emphasis',
  );
}

/**
 * Abas do catálogo: cada uma é uma rota (export estático), por isso links e não Radix Tabs. A
 * troca de operação leva para a mesma seção da outra operação. Sem operação, é a visão geral
 * (/catalogo): os links das operações abrem os produtos e não há seções.
 */
export function CatalogNav({
  operation,
  active = 'products',
}: {
  operation?: CatalogOperation;
  active?: CatalogSection;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <nav aria-label="Operação" className={GROUP}>
        <Link
          href={CATALOG_OVERVIEW_HREF}
          aria-current={operation ? undefined : 'page'}
          className={pillClass(!operation)}
        >
          Visão geral
        </Link>
        {CATALOG_OPERATIONS.map((op) => (
          <Link
            key={op.key}
            href={catalogHref(op, active)}
            aria-current={op.key === operation?.key ? 'page' : undefined}
            className={pillClass(op.key === operation?.key)}
          >
            {op.label}
          </Link>
        ))}
      </nav>
      {operation && (
        <nav aria-label="Seções do catálogo" className={GROUP}>
          {SECTIONS.map(({ key, label }) => (
            <Link
              key={key}
              href={catalogHref(operation, key)}
              aria-current={active === key ? 'page' : undefined}
              className={pillClass(active === key)}
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
