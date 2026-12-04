'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Image from 'next/image';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  ExternalLink,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { ToggleButton, ToggleGroup } from '@/components/ui/toggle-group';
import {
  catalogFacet,
  DEFAULT_CATALOG_FILTERS,
  filterCatalog,
  hasStock,
  formatPrice,
  formatRating,
  isNewProduct,
  nextSort,
  sortCatalog,
  type CatalogAvailability,
  type CatalogFilters,
  type CatalogKind,
  type CatalogRatingFilter,
  type CatalogSort,
  type CatalogSortKey,
  type FacetOption,
} from '@/lib/catalog';
import { downloadCatalogXlsx } from '@/lib/catalog-export';
import { formatShortDate } from '@/lib/format';
import imageLoader from '@/lib/image-loader';
import type { CatalogProduct, CatalogSnapshot } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Linhas renderizadas por vez; o catálogo do BR tem ~4 mil PDPs. */
export const CATALOG_PAGE_SIZE = 50;

const AVAILABILITY: { key: CatalogAvailability; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'available', label: 'Disponíveis' },
  { key: 'unavailable', label: 'Indisponíveis' },
];

const KINDS: { key: CatalogKind; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'product', label: 'Produtos' },
  { key: 'bundle', label: 'Kits' },
  { key: 'variant', label: 'Variações' },
];

/** Linhas visíveis sem rolar: a miniatura delas é o LCP, então carrega com prioridade. */
const PRIORITY_ROWS = 4;

const RATINGS: { key: CatalogRatingFilter; label: string }[] = [
  { key: 'all', label: 'Todas as notas' },
  { key: 'rated', label: 'Com nota' },
  { key: 'unrated', label: 'Sem nota' },
  { key: 'below4', label: 'Nota abaixo de 4' },
];

const SORT_LABELS: Record<CatalogSortKey, string> = {
  name: 'nome',
  brand: 'marca',
  primaryCategory: 'categoria primária',
  categoryId: 'ID da categoria',
  category: 'categoria',
  price: 'preço',
  stock: 'estoque',
  rating: 'nota',
  available: 'status',
};

function SortHeader({
  sortKey,
  sort,
  onSort,
  className,
  title,
  align = 'left',
  children,
}: {
  sortKey: CatalogSortKey;
  sort: CatalogSort;
  onSort: (key: CatalogSortKey) => void;
  className?: string;
  title?: string;
  align?: 'left' | 'right';
  children: ReactNode;
}) {
  const active = sort?.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('py-2 pr-3', align === 'right' && 'text-right', className)}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        title={title ? `${title} · clique para ordenar` : 'Clique para ordenar'}
        className={cn(
          'inline-flex items-center gap-1 uppercase hover:text-high-emphasis',
          active && 'text-high-emphasis',
        )}
      >
        {children}
        <Icon className={cn('h-3 w-3', !active && 'opacity-40')} aria-hidden="true" />
      </button>
    </th>
  );
}

function FacetSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: FacetOption[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-medium-emphasis">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-40 rounded-lg border border-neutral-75 bg-surface px-2 py-1.5 text-sm text-high-emphasis focus:border-primary focus:outline-none"
      >
        <option value="">Todas</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.value} ({o.count.toLocaleString('pt-BR')})
          </option>
        ))}
      </select>
    </label>
  );
}

function ProductRow({
  product,
  isNew,
  priority,
  showStock,
}: {
  product: CatalogProduct;
  isNew: boolean;
  priority: boolean;
  showStock: boolean;
}) {
  const onSale =
    product.salePrice !== null &&
    product.regularPrice !== null &&
    product.salePrice < product.regularPrice;
  return (
    <tr className="border-t border-neutral-75 align-middle">
      <td className="py-2 pr-3">
        {product.image ? (
          // O loader pede ao SFCC a miniatura em 48/96 px em vez da foto original (~70 KB).
          <Image
            loader={imageLoader}
            src={product.image}
            alt=""
            width={48}
            height={48}
            priority={priority}
            className="h-12 w-12 rounded-md bg-neutral-50 object-contain"
          />
        ) : (
          <div className="h-12 w-12 rounded-md bg-neutral-50" aria-hidden="true" />
        )}
      </td>
      <td className="py-2 pr-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-high-emphasis">{product.name || product.sku}</span>
          {isNew && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-2 py-0.5 text-[11px] font-bold text-primary-darkest">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              novo · {formatShortDate(product.firstSeenAt)}
            </span>
          )}
        </div>
        <a
          href={product.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-mono text-xs text-medium-emphasis hover:text-primary-dark hover:underline"
        >
          {product.sku}
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
        {product.isVariant && (
          <span className="ml-2 text-xs text-low-emphasis">variação de {product.productId}</span>
        )}
      </td>
      <td className="hidden py-2 pr-3 text-xs text-medium-emphasis md:table-cell">
        {product.brand ?? '—'}
      </td>
      <td className="hidden py-2 pr-3 text-xs text-medium-emphasis lg:table-cell">
        {product.primaryCategory ?? '—'}
      </td>
      <td className="hidden py-2 pr-3 font-mono text-xs text-medium-emphasis lg:table-cell">
        {product.categoryId ?? '—'}
      </td>
      <td className="hidden py-2 pr-3 text-xs text-medium-emphasis md:table-cell">
        {product.category ?? '—'}
      </td>
      <td className="hidden py-2 pr-3 text-right text-sm sm:table-cell">
        {formatRating(product.rating)}
      </td>
      <td className="py-2 pr-3 text-right text-sm whitespace-nowrap">
        <div className="font-medium text-high-emphasis">{formatPrice(product.salePrice)}</div>
        {onSale && (
          <div className="text-xs text-low-emphasis line-through">
            {formatPrice(product.regularPrice)}
          </div>
        )}
      </td>
      {showStock && (
        <td className="hidden py-2 pr-3 text-right text-sm sm:table-cell">
          {product.stock?.toLocaleString('pt-BR') ?? '—'}
        </td>
      )}
      <td className="py-2 text-right">
        <span
          className={cn(
            'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold',
            product.available ? 'bg-success/10 text-success' : 'bg-alert/10 text-alert',
          )}
        >
          {product.available ? 'Disponível' : 'Indisponível'}
        </span>
      </td>
    </tr>
  );
}

export function CatalogTable({ snapshot }: { snapshot: CatalogSnapshot }) {
  const [filters, setFilters] = useState<CatalogFilters>(DEFAULT_CATALOG_FILTERS);
  const [visible, setVisible] = useState(CATALOG_PAGE_SIZE);

  const [sort, setSort] = useState<CatalogSort>(null);
  // O snapshot publicado sai sem estoque (só o local, de reports/catalog, tem).
  const showStock = useMemo(() => hasStock(snapshot), [snapshot]);
  const products = useMemo(
    () => sortCatalog(filterCatalog(snapshot, filters), sort),
    [snapshot, filters, sort],
  );
  // Categoria primária depende da categoria escolhida ("para quem" existe em várias).
  const categoryOptions = useMemo(() => catalogFacet(snapshot.products, 'category'), [snapshot]);
  const primaryOptions = useMemo(
    () =>
      catalogFacet(
        filters.category
          ? snapshot.products.filter((p) => p.category === filters.category)
          : snapshot.products,
        'primaryCategory',
      ),
    [snapshot, filters.category],
  );
  const brandOptions = useMemo(() => catalogFacet(snapshot.products, 'brand'), [snapshot]);
  const hasExtraFilters = Boolean(
    filters.category || filters.primaryCategory || filters.brand || filters.rating !== 'all',
  );
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const filtered = products.length !== snapshot.products.length;

  const exportXlsx = async () => {
    setExporting(true);
    setExportError(false);
    try {
      await downloadCatalogXlsx(snapshot, products, filtered);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  const update = (patch: Partial<CatalogFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setVisible(CATALOG_PAGE_SIZE);
  };

  const onSort = (key: CatalogSortKey) => {
    setSort((current) => nextSort(current, key));
    setVisible(CATALOG_PAGE_SIZE);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <label className="relative block w-full lg:max-w-sm">
          <span className="sr-only">Buscar no catálogo</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-low-emphasis"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.query}
            onChange={(e) => update({ query: e.target.value })}
            placeholder="Nome, SKU, marca ou categoria"
            className="w-full rounded-lg border border-neutral-75 bg-surface py-2 pr-9 pl-9 text-sm focus:border-primary focus:outline-none"
          />
          {filters.query && (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => update({ query: '' })}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-low-emphasis hover:text-high-emphasis"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup label="Filtrar por novidade">
            <ToggleButton
              size="sm"
              pressed={!filters.onlyNew}
              onClick={() => update({ onlyNew: false })}
            >
              Catálogo todo
            </ToggleButton>
            <ToggleButton
              size="sm"
              pressed={filters.onlyNew}
              onClick={() => update({ onlyNew: true })}
            >
              Só novos
            </ToggleButton>
          </ToggleGroup>
          <ToggleGroup label="Filtrar por disponibilidade">
            {AVAILABILITY.map(({ key, label }) => (
              <ToggleButton
                key={key}
                size="sm"
                pressed={filters.availability === key}
                onClick={() => update({ availability: key })}
              >
                {label}
              </ToggleButton>
            ))}
          </ToggleGroup>
          <ToggleGroup label="Filtrar por tipo">
            {KINDS.map(({ key, label }) => (
              <ToggleButton
                key={key}
                size="sm"
                pressed={filters.kind === key}
                onClick={() => update({ kind: key })}
              >
                {label}
              </ToggleButton>
            ))}
          </ToggleGroup>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <FacetSelect
          label="Categoria"
          value={filters.category}
          options={categoryOptions}
          onChange={(category) => update({ category, primaryCategory: '' })}
        />
        <FacetSelect
          label="Categoria primária"
          value={filters.primaryCategory}
          options={primaryOptions}
          onChange={(primaryCategory) => update({ primaryCategory })}
        />
        <FacetSelect
          label="Marca"
          value={filters.brand}
          options={brandOptions}
          onChange={(brand) => update({ brand })}
        />
        <label className="flex flex-col gap-1 text-xs text-medium-emphasis">
          Nota
          <select
            value={filters.rating}
            onChange={(e) => update({ rating: e.target.value as CatalogRatingFilter })}
            className="rounded-lg border border-neutral-75 bg-surface px-2 py-1.5 text-sm text-high-emphasis focus:border-primary focus:outline-none"
          >
            {RATINGS.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {hasExtraFilters && (
          <button
            type="button"
            onClick={() => update({ category: '', primaryCategory: '', brand: '', rating: 'all' })}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-primary-dark hover:underline"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Limpar filtros
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-medium-emphasis" aria-live="polite">
          {products.length.toLocaleString('pt-BR')} PDP(s) ·{' '}
          {sort
            ? `ordenado por ${SORT_LABELS[sort.key]} (${sort.direction === 'asc' ? 'crescente' : 'decrescente'})`
            : 'novos primeiro, depois pelo código mais alto'}
        </p>
        <div className="flex items-center gap-2">
          {exportError && (
            <span role="alert" className="text-xs text-alert">
              Não foi possível gerar o Excel.
            </span>
          )}
          <button
            type="button"
            onClick={exportXlsx}
            disabled={exporting || products.length === 0}
            title={
              filtered
                ? 'Baixa só os PDPs que passam nos filtros atuais'
                : 'Baixa todos os PDPs do catálogo'
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-75 bg-surface px-3 py-1.5 text-xs font-medium text-high-emphasis shadow-tiny hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {filtered ? 'Baixar Excel (filtrado)' : 'Baixar Excel'}
          </button>
        </div>
      </div>

      {products.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-75 p-6 text-center text-sm text-medium-emphasis">
          {filters.onlyNew
            ? 'Nenhum produto novo desde o primeiro download.'
            : 'Nenhum produto com esses filtros.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-low-emphasis uppercase">
              <tr>
                {/* 48 px da miniatura + 12 px de pr-3; com menos a imagem era espremida. */}
                <th scope="col" className="w-15 py-2 pr-3">
                  <span className="sr-only">Imagem</span>
                </th>
                <SortHeader sortKey="name" sort={sort} onSort={onSort}>
                  Produto
                </SortHeader>
                <SortHeader
                  sortKey="brand"
                  sort={sort}
                  onSort={onSort}
                  className="hidden md:table-cell"
                >
                  Marca
                </SortHeader>
                <SortHeader
                  sortKey="primaryCategory"
                  sort={sort}
                  onSort={onSort}
                  className="hidden lg:table-cell"
                  title="PrimaryCategory"
                >
                  Categoria primária
                </SortHeader>
                <SortHeader
                  sortKey="categoryId"
                  sort={sort}
                  onSort={onSort}
                  className="hidden lg:table-cell"
                  title="CategoryID"
                >
                  ID da categoria
                </SortHeader>
                <SortHeader
                  sortKey="category"
                  sort={sort}
                  onSort={onSort}
                  className="hidden md:table-cell"
                  title="CategoryName"
                >
                  Categoria
                </SortHeader>
                <SortHeader
                  sortKey="rating"
                  sort={sort}
                  onSort={onSort}
                  className="hidden sm:table-cell"
                  title="AverageRating"
                  align="right"
                >
                  Nota
                </SortHeader>
                <SortHeader
                  sortKey="price"
                  sort={sort}
                  onSort={onSort}
                  title="Preço por"
                  align="right"
                >
                  Preço
                </SortHeader>
                {showStock && (
                  <SortHeader
                    sortKey="stock"
                    sort={sort}
                    onSort={onSort}
                    className="hidden sm:table-cell"
                    align="right"
                  >
                    Estoque
                  </SortHeader>
                )}
                <SortHeader
                  sortKey="available"
                  sort={sort}
                  onSort={onSort}
                  align="right"
                  className="pr-0"
                >
                  Status
                </SortHeader>
              </tr>
            </thead>
            <tbody>
              {products.slice(0, visible).map((product, i) => (
                <ProductRow
                  key={product.sku}
                  product={product}
                  isNew={isNewProduct(product, snapshot.baselineAt)}
                  priority={i < PRIORITY_ROWS}
                  showStock={showStock}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {products.length > visible && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setVisible((v) => v + CATALOG_PAGE_SIZE)}
            className="rounded-lg border border-neutral-75 bg-surface px-4 py-2 text-sm font-medium text-high-emphasis shadow-tiny hover:bg-neutral-50"
          >
            Mostrar mais ({(products.length - visible).toLocaleString('pt-BR')} restantes)
          </button>
        </div>
      )}
    </div>
  );
}
