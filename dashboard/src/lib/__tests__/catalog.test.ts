import { describe, it, expect } from 'vitest';
import {
  catalogFacet,
  DEFAULT_CATALOG_FILTERS,
  filterCatalog,
  formatPrice,
  formatRating,
  isNewProduct,
  nextSort,
  skuNumber,
  sortCatalog,
  summarizeCatalog,
} from '../catalog';
import { makeCatalogProduct } from '@/test/fixtures';
import type { CatalogProduct, CatalogSnapshot } from '../types';

const BASE = '2026-10-30T10:00:00.000Z';
const LATER = '2026-10-31T10:00:00.000Z';

const snapshot: CatalogSnapshot = {
  operation: 'natura-BR',
  fetchedAt: LATER,
  baselineAt: BASE,
  source: { file: '/Impex/catalog_export_retrofit.psv', rows: 5 },
  products: [
    makeCatalogProduct({ sku: 'NATBRA-500', name: 'Kit Ekos', isBundle: true, brand: 'Ekos' }),
    makeCatalogProduct({ sku: 'NATBRA-10', name: 'Batom Una', firstSeenAt: LATER }),
    makeCatalogProduct({ sku: 'NATBRA-900', name: 'Perfume Lúna', available: false }),
    makeCatalogProduct({ sku: 'NATBRA-77', productId: 'NATBRA-PAI77', isVariant: true }),
  ],
};

const skus = (products: CatalogProduct[]) => products.map((p) => p.sku);

describe('catálogo', () => {
  it('novos primeiro, depois pelo maior código', () => {
    expect(skus(filterCatalog(snapshot, DEFAULT_CATALOG_FILTERS))).toEqual([
      'NATBRA-10',
      'NATBRA-900',
      'NATBRA-500',
      'NATBRA-77',
    ]);
  });

  it('só novos', () => {
    expect(skus(filterCatalog(snapshot, { ...DEFAULT_CATALOG_FILTERS, onlyNew: true }))).toEqual([
      'NATBRA-10',
    ]);
    expect(isNewProduct(snapshot.products[0], BASE)).toBe(false);
  });

  it('filtra por disponibilidade e tipo', () => {
    expect(
      skus(filterCatalog(snapshot, { ...DEFAULT_CATALOG_FILTERS, availability: 'unavailable' })),
    ).toEqual(['NATBRA-900']);
    expect(skus(filterCatalog(snapshot, { ...DEFAULT_CATALOG_FILTERS, kind: 'bundle' }))).toEqual([
      'NATBRA-500',
    ]);
    expect(skus(filterCatalog(snapshot, { ...DEFAULT_CATALOG_FILTERS, kind: 'variant' }))).toEqual([
      'NATBRA-77',
    ]);
    expect(skus(filterCatalog(snapshot, { ...DEFAULT_CATALOG_FILTERS, kind: 'product' }))).toEqual([
      'NATBRA-10',
      'NATBRA-900',
    ]);
  });

  it('busca por nome sem acento, SKU ou marca', () => {
    const search = (query: string) =>
      skus(filterCatalog(snapshot, { ...DEFAULT_CATALOG_FILTERS, query }));
    expect(search('luna')).toEqual(['NATBRA-900']);
    expect(search('natbra-50')).toEqual(['NATBRA-500']);
    expect(search('EKOS')).toEqual(['NATBRA-500']);
  });

  it('resumo', () => {
    expect(summarizeCatalog(snapshot)).toEqual({
      total: 4,
      available: 3,
      bundles: 1,
      variants: 1,
      newProducts: 1,
    });
  });

  it('código e preço', () => {
    expect(skuNumber('NATBRA-294522')).toBe(294522);
    expect(skuNumber('sem-numero-x')).toBe(0);
    expect(formatPrice(null)).toBe('—');
    expect(formatPrice(92.95).replace(/\s/g, ' ')).toBe('R$ 92,95');
  });
});

describe('filtros por categoria, marca e nota', () => {
  const products = [
    makeCatalogProduct({
      sku: 'NATBRA-1',
      category: 'perfumaria',
      primaryCategory: 'para quem',
      brand: 'Luna',
      rating: 4.8,
    }),
    makeCatalogProduct({
      sku: 'NATBRA-2',
      category: 'presentes',
      primaryCategory: 'para quem',
      brand: 'Ekos',
      rating: 3.2,
    }),
    makeCatalogProduct({
      sku: 'NATBRA-3',
      category: 'perfumaria',
      primaryCategory: 'feminino',
      brand: 'Ekos',
      rating: null,
    }),
  ];
  const snap: CatalogSnapshot = { ...snapshot, products };
  const skus = (patch: Partial<typeof DEFAULT_CATALOG_FILTERS>) =>
    filterCatalog(snap, { ...DEFAULT_CATALOG_FILTERS, ...patch })
      .map((p) => p.sku)
      .sort();

  it('categoria, categoria primária e marca filtram pelo valor exato e se combinam', () => {
    expect(skus({ category: 'perfumaria' })).toEqual(['NATBRA-1', 'NATBRA-3']);
    expect(skus({ primaryCategory: 'para quem' })).toEqual(['NATBRA-1', 'NATBRA-2']);
    expect(skus({ category: 'perfumaria', brand: 'Ekos' })).toEqual(['NATBRA-3']);
  });

  it('nota: com, sem e abaixo de 4', () => {
    expect(skus({ rating: 'rated' })).toEqual(['NATBRA-1', 'NATBRA-2']);
    expect(skus({ rating: 'unrated' })).toEqual(['NATBRA-3']);
    expect(skus({ rating: 'below4' })).toEqual(['NATBRA-2']);
  });

  it('opções do filtro: valores distintos em ordem alfabética com a contagem', () => {
    expect(catalogFacet(products, 'brand')).toEqual([
      { value: 'Ekos', count: 2 },
      { value: 'Luna', count: 1 },
    ]);
    expect(catalogFacet([makeCatalogProduct()], 'category')).toEqual([]);
  });
});

describe('ordenação por coluna', () => {
  const products = [
    makeCatalogProduct({ sku: 'NATBRA-1', name: 'Óleo', rating: 4.2, salePrice: 50 }),
    makeCatalogProduct({ sku: 'NATBRA-2', name: 'batom', rating: null, salePrice: 10 }),
    makeCatalogProduct({ sku: 'NATBRA-3', name: 'Creme', rating: 4.9, salePrice: null }),
    makeCatalogProduct({ sku: 'NATBRA-4', name: 'Água', rating: 3.1, salePrice: 30 }),
  ];
  const order = (key: Parameters<typeof nextSort>[1], direction: 'asc' | 'desc') =>
    sortCatalog(products, { key, direction }).map((p) => p.sku);

  it('sem ordenação escolhida mantém a ordem recebida', () => {
    expect(sortCatalog(products, null)).toBe(products);
  });

  it('texto em ordem alfabética do português, sem diferenciar acento e maiúscula', () => {
    expect(order('name', 'asc')).toEqual(['NATBRA-4', 'NATBRA-2', 'NATBRA-3', 'NATBRA-1']);
  });

  it('números nas duas direções, com os vazios sempre no fim', () => {
    expect(order('rating', 'asc')).toEqual(['NATBRA-4', 'NATBRA-1', 'NATBRA-3', 'NATBRA-2']);
    expect(order('rating', 'desc')).toEqual(['NATBRA-3', 'NATBRA-1', 'NATBRA-4', 'NATBRA-2']);
    expect(order('price', 'desc')).toEqual(['NATBRA-1', 'NATBRA-4', 'NATBRA-2', 'NATBRA-3']);
  });

  it('clicar no cabeçalho alterna crescente → decrescente → padrão', () => {
    const asc = nextSort(null, 'rating');
    expect(asc).toEqual({ key: 'rating', direction: 'asc' });
    const desc = nextSort(asc, 'rating');
    expect(desc).toEqual({ key: 'rating', direction: 'desc' });
    expect(nextSort(desc, 'rating')).toBeNull();
    expect(nextSort(desc, 'brand')).toEqual({ key: 'brand', direction: 'asc' });
  });

  it('formata a nota com uma casa decimal', () => {
    expect(formatRating(4.5)).toBe('4,5');
    expect(formatRating(5)).toBe('5,0');
    expect(formatRating(null)).toBe('—');
  });

  it('nome vazio ordena pelo SKU; categoria ausente fica no fim nas duas direções', () => {
    const items = [
      makeCatalogProduct({ sku: 'NATBRA-9', name: '', category: undefined }),
      makeCatalogProduct({ sku: 'NATBRA-5', name: 'Batom', category: 'maquiagem' }),
      makeCatalogProduct({ sku: 'NATBRA-7', name: 'Creme', category: 'corpo e banho' }),
    ];
    const by = (key: 'name' | 'category', direction: 'asc' | 'desc') =>
      sortCatalog(items, { key, direction }).map((p) => p.sku);
    expect(by('name', 'asc')).toEqual(['NATBRA-5', 'NATBRA-7', 'NATBRA-9']);
    expect(by('category', 'asc')).toEqual(['NATBRA-7', 'NATBRA-5', 'NATBRA-9']);
    expect(by('category', 'desc')).toEqual(['NATBRA-5', 'NATBRA-7', 'NATBRA-9']);
  });
});
