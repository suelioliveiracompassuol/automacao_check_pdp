import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeCatalogProduct } from '@/test/fixtures';
import type { CatalogSnapshot } from '@/lib/types';

const api = vi.hoisted(() => ({ readCatalogSnapshot: vi.fn() }));
vi.mock('@/lib/catalog-snapshot-client', () => api);

const auth = vi.hoisted(() => ({
  user: null as { uid: string; email: string } | null,
  loading: false,
}));
vi.mock('@/components/auth-context', () => ({
  useAuth: () => auth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/auth-login', () => ({ AuthLogin: () => <div>login</div> }));

import CatalogPage from '../catalogo/[operacao]/page';

const renderPage = async (operacao = 'natura-br') =>
  render(await CatalogPage({ params: Promise.resolve({ operacao }) }));

const BASE = '2026-10-30T10:00:00.000Z';

const snapshot: CatalogSnapshot = {
  operation: 'natura-BR',
  fetchedAt: BASE,
  baselineAt: BASE,
  source: { file: 'catalog_export_retrofit.psv', rows: 3 },
  products: [makeCatalogProduct(), makeCatalogProduct({ sku: 'NATBRA-2', isBundle: true })],
};

describe('CatalogPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = null;
    auth.loading = false;
    api.readCatalogSnapshot.mockResolvedValue(snapshot);
  });

  it('sem login, avisa que precisa entrar e não busca nem mostra produtos', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Catálogo Natura BR' })).toBeInTheDocument();
    expect(screen.getByText(/precisa estar logado para ver o catálogo/)).toBeInTheDocument();
    expect(api.readCatalogSnapshot).not.toHaveBeenCalled();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('enquanto verifica o login, não busca', async () => {
    auth.loading = true;
    await renderPage();
    expect(screen.getByText('Verificando autenticação…')).toBeInTheDocument();
    expect(api.readCatalogSnapshot).not.toHaveBeenCalled();
  });

  it('logado, lê do Firestore e no primeiro download avisa que ainda não há novos', async () => {
    auth.user = { uid: 'u1', email: 'a@b.c' };
    await renderPage();
    expect(await screen.findByText(/Este é o primeiro download/)).toBeInTheDocument();
    expect(api.readCatalogSnapshot).toHaveBeenCalledWith('natura-BR');
    expect(screen.getByText(/catalog_export_retrofit\.psv/)).toBeInTheDocument();
    const summary = within(screen.getByRole('region', { name: 'Resumo do catálogo' }));
    expect(summary.getByText('PDPs').nextSibling).toHaveTextContent('2');
    expect(summary.getByText('Kits').nextSibling).toHaveTextContent('1');
  });

  it('logado, sem catálogo publicado, explica de onde ele vem', async () => {
    auth.user = { uid: 'u1', email: 'a@b.c' };
    api.readCatalogSnapshot.mockResolvedValue(null);
    await renderPage();
    expect(await screen.findByText(/Ainda não há catálogo publicado/)).toBeInTheDocument();
  });

  it('erro de leitura (ex.: sem permissão) vira aviso', async () => {
    auth.user = { uid: 'u1', email: 'a@b.c' };
    api.readCatalogSnapshot.mockRejectedValue(new Error('permission-denied'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar o catálogo',
    );
  });
});
