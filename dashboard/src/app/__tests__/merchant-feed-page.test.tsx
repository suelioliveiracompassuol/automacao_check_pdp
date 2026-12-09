import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeMerchantFeedReport } from '@/test/fixtures';

const api = vi.hoisted(() => ({ readMerchantFeedReport: vi.fn() }));
vi.mock('@/lib/merchant-feed-client', () => api);

const auth = vi.hoisted(() => ({
  user: null as { uid: string; email: string } | null,
  loading: false,
}));
vi.mock('@/components/auth-context', () => ({
  useAuth: () => auth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/auth-login', () => ({ AuthLogin: () => <div>login</div> }));

import MerchantFeedPage from '../catalogo/[operacao]/feed-google/page';

const renderPage = async (operacao = 'natura-br') =>
  render(await MerchantFeedPage({ params: Promise.resolve({ operacao }) }));
import { MerchantFeedClient } from '../catalogo/[operacao]/feed-google/merchant-feed-client';

describe('MerchantFeedPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = null;
    auth.loading = false;
    api.readMerchantFeedReport.mockResolvedValue(makeMerchantFeedReport());
  });

  it('sem login, avisa que precisa entrar e não busca nem mostra dados', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Feed do Google Natura BR' })).toBeInTheDocument();
    expect(screen.getByText('Acesso Restrito')).toBeInTheDocument();
    expect(
      screen.getByText(/precisa estar logado para ver a análise do feed do Google/),
    ).toBeInTheDocument();
    expect(api.readMerchantFeedReport).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: 'Resumo do feed' })).not.toBeInTheDocument();
  });

  it('enquanto verifica o login não mostra nada', async () => {
    auth.loading = true;
    await renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Verificando autenticação');
    expect(api.readMerchantFeedReport).not.toHaveBeenCalled();
  });

  it('com login, busca no Firestore e mostra o painel', async () => {
    auth.user = { uid: 'u1', email: 'a@b.com' };
    await renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando análise do feed');
    expect(await screen.findByRole('region', { name: 'Resumo do feed' })).toBeInTheDocument();
    expect(api.readMerchantFeedReport).toHaveBeenCalledWith('natura-BR');
    expect(screen.getByText(/googleMerchantCenter\.xml · gerado em/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Feed Google' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Qualidade' })).toHaveAttribute(
      'href',
      '/catalogo/natura-br/qualidade',
    );
  });

  it('outra operação: título, leitura no Firestore e troca de operação na mesma seção', async () => {
    auth.user = { uid: 'u1', email: 'a@b.com' };
    await renderPage('avon-br');
    expect(screen.getByRole('heading', { name: 'Feed do Google Avon BR' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Resumo do feed' })).toBeInTheDocument();
    expect(api.readMerchantFeedReport).toHaveBeenCalledWith('avon-BR');
    const operations = within(screen.getByRole('navigation', { name: 'Operação' }));
    expect(operations.getByRole('link', { name: 'Avon BR' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(operations.getByRole('link', { name: 'Natura BR' })).toHaveAttribute(
      'href',
      '/catalogo/natura-br/feed-google',
    );
    expect(screen.getByRole('link', { name: 'Qualidade' })).toHaveAttribute(
      'href',
      '/catalogo/avon-br/qualidade',
    );
  });

  it('sem data de geração do arquivo mostra só a da análise', async () => {
    auth.user = { uid: 'u1', email: 'a@b.com' };
    api.readMerchantFeedReport.mockResolvedValue(
      makeMerchantFeedReport({ source: { file: 'googleMerchantCenter.xml', bytes: 1 } }),
    );
    await renderPage();
    expect(await screen.findByText(/googleMerchantCenter\.xml · analisado em/)).toBeInTheDocument();
  });

  it('com login e sem análise publicada, explica como gerar', async () => {
    auth.user = { uid: 'u1', email: 'a@b.com' };
    api.readMerchantFeedReport.mockResolvedValue(null);
    await renderPage();
    expect(await screen.findByText('npm run merchant-feed:ci')).toBeInTheDocument();
  });

  it('mostra erro quando a leitura falha', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    auth.user = { uid: 'u1', email: 'a@b.com' };
    api.readMerchantFeedReport.mockRejectedValue(new Error('permission-denied'));
    await renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar a análise do feed',
    );
  });

  it('análise local (npm run dev) aparece sem login e sem Firestore', () => {
    render(<MerchantFeedClient operation="natura-BR" localReport={makeMerchantFeedReport()} />);
    expect(screen.getByRole('note')).toHaveTextContent('Análise local');
    expect(screen.getByRole('region', { name: 'Resumo do feed' })).toBeInTheDocument();
    expect(screen.queryByText('Acesso Restrito')).not.toBeInTheDocument();
    expect(api.readMerchantFeedReport).not.toHaveBeenCalled();
  });
});
