import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';

const nav = vi.hoisted(() => ({
  redirect: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));
vi.mock('next/navigation', () => nav);

import {
  CATALOG_OPERATIONS,
  catalogHref,
  catalogOperationBySlug,
  catalogStaticParams,
  DEFAULT_CATALOG_OPERATION,
  resolveCatalogOperation,
} from '../catalog-operations';
import { FEED_OPERATION_EXAMPLES } from '../merchant-feed-sources';
import LegacyQualityPage from '@/app/catalogo/qualidade/page';
import LegacyProfilePage from '@/app/catalogo/perfil/page';
import LegacyFeedPage from '@/app/catalogo/feed-google/page';

/** Chaves de um Record<string, { file }> do monitor, lidas do código (sem executar o script). */
function monitorOperations(file: string, constant: string): string[] {
  const text = fs.readFileSync(path.resolve(__dirname, '../../../../src', file), 'utf-8');
  const body = text.match(new RegExp(`${constant}[^=]*= \\{([\\s\\S]*?)\\n\\};`))?.[1] ?? '';
  return [...body.matchAll(/"([^"]+)":\s*\{\s*file:/g)].map((m) => m[1]);
}

describe('catalog-operations', () => {
  it('tem as mesmas operações que o monitor publica (catálogo e feed do Google)', () => {
    const keys = CATALOG_OPERATIONS.map((op) => op.key);
    expect(keys).toEqual(['natura-BR', 'avon-BR']);
    expect(monitorOperations('catalog/sfcc.ts', 'CATALOG_SOURCES')).toEqual(keys);
    expect(monitorOperations('merchantFeed/index.ts', 'MERCHANT_FEED_SOURCES')).toEqual(keys);
    // Toda operação tem os exemplos da aba "Como o arquivo é montado".
    expect(Object.keys(FEED_OPERATION_EXAMPLES)).toEqual(keys);
  });

  it('monta as rotas por operação e acha a operação pelo segmento', () => {
    const avon = catalogOperationBySlug('avon-br')!;
    expect(avon).toMatchObject({ key: 'avon-BR', label: 'Avon BR' });
    expect(catalogHref(avon, 'products')).toBe('/catalogo/avon-br');
    expect(catalogHref(avon, 'quality')).toBe('/catalogo/avon-br/qualidade');
    expect(catalogHref(avon, 'profile')).toBe('/catalogo/avon-br/perfil');
    expect(catalogHref(avon, 'merchantFeed')).toBe('/catalogo/avon-br/feed-google');
    expect(catalogOperationBySlug('natura')).toBeUndefined();
    expect(catalogStaticParams()).toEqual([{ operacao: 'natura-br' }, { operacao: 'avon-br' }]);
    expect(catalogOperationBySlug('minha-loja')).toBeUndefined();
  });

  it('operação desconhecida na rota vira 404', async () => {
    await expect(resolveCatalogOperation(Promise.resolve({ operacao: 'avon-br' }))).resolves.toBe(
      catalogOperationBySlug('avon-br'),
    );
    await expect(resolveCatalogOperation(Promise.resolve({ operacao: 'xpto' }))).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );
  });

  it('os endereços de antes das operações levam para a operação padrão (/catalogo é a matriz)', () => {
    expect(DEFAULT_CATALOG_OPERATION.key).toBe('natura-BR');
    LegacyQualityPage();
    LegacyProfilePage();
    LegacyFeedPage();
    expect(nav.redirect.mock.calls.map((c) => c[0])).toEqual([
      '/catalogo/natura-br/qualidade',
      '/catalogo/natura-br/perfil',
      '/catalogo/natura-br/feed-google',
    ]);
  });
});
