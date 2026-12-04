import type { CatalogProduct, CatalogSnapshot } from './types';

export type CatalogAvailability = 'all' | 'available' | 'unavailable';
export type CatalogKind = 'all' | 'product' | 'bundle' | 'variant';
export type CatalogRatingFilter = 'all' | 'rated' | 'unrated' | 'below4';

export interface CatalogFilters {
  query: string;
  availability: CatalogAvailability;
  kind: CatalogKind;
  onlyNew: boolean;
  /** Valor exato de CategoryName; '' = todas. */
  category: string;
  /** Valor exato de PrimaryCategory; '' = todas. */
  primaryCategory: string;
  /** Valor exato de Brand; '' = todas. */
  brand: string;
  rating: CatalogRatingFilter;
}

export const DEFAULT_CATALOG_FILTERS: CatalogFilters = {
  query: '',
  availability: 'all',
  kind: 'all',
  onlyNew: false,
  category: '',
  primaryCategory: '',
  brand: '',
  rating: 'all',
};

/** Nota abaixo da qual o filtro "abaixo de 4" mostra o produto. */
export const LOW_RATING = 4;

function matchesRating(rating: number | null, filter: CatalogRatingFilter): boolean {
  switch (filter) {
    case 'rated':
      return rating !== null;
    case 'unrated':
      return rating === null;
    case 'below4':
      return rating !== null && rating < LOW_RATING;
    default:
      return true;
  }
}

/**
 * O snapshot publicado (Firestore) sai sem estoque; só o local (reports/catalog) tem.
 * Sem estoque, a tabela e o Excel não mostram a coluna.
 */
export function hasStock(snapshot: CatalogSnapshot): boolean {
  return snapshot.products.some((p) => p.stock !== undefined);
}

/** Apareceu depois do primeiro download (o feed não tem data de lançamento). */
export function isNewProduct(product: CatalogProduct, baselineAt: string): boolean {
  return product.firstSeenAt > baselineAt;
}

/** Parte numérica do código (NATBRA-294522 → 294522): códigos maiores são mais recentes. */
export function skuNumber(sku: string): number {
  const n = Number(sku.match(/(\d+)$/)?.[1]);
  return Number.isFinite(n) ? n : 0;
}

function kindOf(product: CatalogProduct): Exclude<CatalogKind, 'all'> {
  if (product.isVariant) {
    return 'variant';
  }
  return product.isBundle ? 'bundle' : 'product';
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Filtra e ordena: novos primeiro (pela data em que surgiram), depois pelo maior código. */
export function filterCatalog(
  snapshot: CatalogSnapshot,
  filters: CatalogFilters,
): CatalogProduct[] {
  const query = normalize(filters.query.trim());
  return snapshot.products
    .filter((p) => {
      if (filters.onlyNew && !isNewProduct(p, snapshot.baselineAt)) {
        return false;
      }
      if (
        filters.availability !== 'all' &&
        p.available !== (filters.availability === 'available')
      ) {
        return false;
      }
      if (filters.kind !== 'all' && kindOf(p) !== filters.kind) {
        return false;
      }
      if (filters.category && (p.category ?? '') !== filters.category) {
        return false;
      }
      if (filters.primaryCategory && (p.primaryCategory ?? '') !== filters.primaryCategory) {
        return false;
      }
      if (filters.brand && (p.brand ?? '') !== filters.brand) {
        return false;
      }
      if (!matchesRating(p.rating, filters.rating)) {
        return false;
      }
      if (query) {
        const haystack = normalize(
          [p.sku, p.name, p.brand, p.category, p.primaryCategory, p.categoryId].join(' '),
        );
        return haystack.includes(query);
      }
      return true;
    })
    .sort(
      (a, b) =>
        b.firstSeenAt.localeCompare(a.firstSeenAt) ||
        skuNumber(b.sku) - skuNumber(a.sku) ||
        a.sku.localeCompare(b.sku),
    );
}

// --- Ordenação por coluna ------------------------------------------------------------------

export type CatalogSortKey =
  | 'name'
  | 'brand'
  | 'primaryCategory'
  | 'categoryId'
  | 'category'
  | 'price'
  | 'stock'
  | 'rating'
  | 'available';

export type SortDirection = 'asc' | 'desc';

/** null = ordem padrão (novos primeiro, depois pelo código mais alto). */
export type CatalogSort = { key: CatalogSortKey; direction: SortDirection } | null;

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

function sortValue(p: CatalogProduct, key: CatalogSortKey): string | number | null {
  switch (key) {
    case 'name':
      return p.name || p.sku;
    case 'price':
      return p.salePrice;
    case 'stock':
      return p.stock ?? null;
    case 'rating':
      return p.rating;
    case 'available':
      return p.available ? 1 : 0;
    default:
      return p[key] || null;
  }
}

/**
 * Ordena pela coluna escolhida. Vazios (sem nota, sem categoria…) ficam sempre no fim, nas
 * duas direções; empates mantêm a ordem padrão que veio de `filterCatalog`.
 */
export function sortCatalog(products: CatalogProduct[], sort: CatalogSort): CatalogProduct[] {
  if (!sort) {
    return products;
  }
  const sign = sort.direction === 'asc' ? 1 : -1;
  return products
    .map((product, index) => ({ product, index, value: sortValue(product, sort.key) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) {
        return (a.value === null ? 1 : 0) - (b.value === null ? 1 : 0) || a.index - b.index;
      }
      const diff =
        typeof a.value === 'number' && typeof b.value === 'number'
          ? a.value - b.value
          : collator.compare(String(a.value), String(b.value));
      return sign * diff || a.index - b.index;
    })
    .map(({ product }) => product);
}

/** Próximo estado ao clicar no cabeçalho: crescente → decrescente → ordem padrão. */
export function nextSort(current: CatalogSort, key: CatalogSortKey): CatalogSort {
  if (current?.key !== key) {
    return { key, direction: 'asc' };
  }
  return current.direction === 'asc' ? { key, direction: 'desc' } : null;
}

// --- Opções dos filtros ----------------------------------------------------------------------

export interface FacetOption {
  value: string;
  count: number;
}

/** Valores distintos de um campo, em ordem alfabética, com quantos PDPs têm cada um. */
export function catalogFacet(
  products: CatalogProduct[],
  field: 'category' | 'primaryCategory' | 'brand',
): FacetOption[] {
  const counts = new Map<string, number>();
  for (const p of products) {
    const value = p[field];
    if (value) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => collator.compare(a.value, b.value));
}

export interface CatalogSummary {
  total: number;
  available: number;
  bundles: number;
  variants: number;
  newProducts: number;
}

export function summarizeCatalog(snapshot: CatalogSnapshot): CatalogSummary {
  const { products, baselineAt } = snapshot;
  return {
    total: products.length,
    available: products.filter((p) => p.available).length,
    bundles: products.filter((p) => p.isBundle && !p.isVariant).length,
    variants: products.filter((p) => p.isVariant).length,
    newProducts: products.filter((p) => isNewProduct(p, baselineAt)).length,
  };
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatPrice(value: number | null): string {
  return value === null ? '—' : BRL.format(value);
}

/** Nota média (AverageRating) com uma casa: 4.5 → "4,5"; sem avaliação → "—". */
export function formatRating(value: number | null): string {
  return value === null
    ? '—'
    : value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
