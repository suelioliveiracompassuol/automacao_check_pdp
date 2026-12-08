import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeCatalogQualityReport, makeProfileQuestion } from '@/test/fixtures';

const api = vi.hoisted(() => ({ readCatalogQuality: vi.fn() }));
vi.mock('@/lib/catalog-quality-client', () => api);

const auth = vi.hoisted(() => ({
  user: null as { uid: string; email: string } | null,
  loading: false,
}));
vi.mock('@/components/auth-context', () => ({
  useAuth: () => auth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/auth-login', () => ({ AuthLogin: () => <div>login</div> }));

import CatalogProfilePage from '../catalogo/[operacao]/perfil/page';

const renderPage = async (operacao = 'natura-br') =>
  render(await CatalogProfilePage({ params: Promise.resolve({ operacao }) }));
import { CatalogQualityClient } from '../catalogo/[operacao]/qualidade/catalog-quality-client';

const withCoverage = () =>
  makeCatalogQualityReport({ profileCoverage: { questions: [makeProfileQuestion()] } });

describe('CatalogProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = null;
    auth.loading = false;
    api.readCatalogQuality.mockResolvedValue(withCoverage());
  });

  it('sem login, avisa que precisa entrar e não busca dados', async () => {
    await renderPage();
    expect(
      screen.getByRole('heading', { name: 'Atributos de perfil no catálogo Natura BR' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/precisa estar logado para ver os atributos de perfil/),
    ).toBeInTheDocument();
    expect(api.readCatalogQuality).not.toHaveBeenCalled();
  });

  it('com login, lê o documento da validação e mostra a cobertura', async () => {
    auth.user = { uid: 'u1', email: 'a@b.com' };
    await renderPage();
    expect(await screen.findByRole('article', { name: 'química' })).toBeInTheDocument();
    expect(api.readCatalogQuality).toHaveBeenCalledWith('natura-BR');
    expect(screen.getByRole('link', { name: 'Atributos de perfil' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.queryByRole('region', { name: 'Resumo da validação' })).not.toBeInTheDocument();
  });

  it('validação publicada antes da aba avisa que entra na próxima rodada', async () => {
    auth.user = { uid: 'u1', email: 'a@b.com' };
    api.readCatalogQuality.mockResolvedValue(makeCatalogQualityReport());
    await renderPage();
    expect(await screen.findByText(/ainda não tem os atributos de perfil/)).toBeInTheDocument();
  });

  it('validação local (npm run dev) aparece sem login e sem Firestore', () => {
    render(
      <CatalogQualityClient operation="natura-BR" view="profile" localReport={withCoverage()} />,
    );
    expect(screen.getByRole('note')).toHaveTextContent('Validação local');
    expect(screen.getByRole('article', { name: 'química' })).toBeInTheDocument();
    expect(api.readCatalogQuality).not.toHaveBeenCalled();
  });

  it('na aba de qualidade a validação local mostra o painel de problemas', () => {
    render(<CatalogQualityClient operation="natura-BR" localReport={withCoverage()} />);
    expect(screen.getByRole('region', { name: 'Resumo da validação' })).toBeInTheDocument();
  });
});
