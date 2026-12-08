import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeCatalogQualityReport, makeMerchantFeedReport } from '@/test/fixtures';

const quality = vi.hoisted(() => ({ readCatalogQuality: vi.fn() }));
vi.mock('@/lib/catalog-quality-client', () => quality);
const feed = vi.hoisted(() => ({ readMerchantFeedSummary: vi.fn() }));
vi.mock('@/lib/merchant-feed-client', () => feed);

const auth = vi.hoisted(() => ({
  user: null as { uid: string; email: string } | null,
  loading: false,
}));
vi.mock('@/components/auth-context', () => ({
  useAuth: () => auth,
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/auth-login', () => ({ AuthLogin: () => <div>login</div> }));

import CatalogOverviewPage from '../catalogo/page';

describe('CatalogOverviewPage (/catalogo)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = null;
    auth.loading = false;
    quality.readCatalogQuality.mockImplementation(async (op: string) =>
      op === 'natura-BR' ? makeCatalogQualityReport() : null,
    );
    feed.readMerchantFeedSummary.mockImplementation(async (op: string) =>
      op === 'natura-BR' ? makeMerchantFeedReport() : null,
    );
  });

  it('sem login, avisa que precisa entrar e não busca dados; o menu leva às operações', () => {
    render(<CatalogOverviewPage />);
    expect(screen.getByRole('heading', { name: 'Catálogo' })).toBeInTheDocument();
    expect(
      screen.getByText(/precisa estar logado para ver o resumo do catálogo/),
    ).toBeInTheDocument();
    expect(quality.readCatalogQuality).not.toHaveBeenCalled();
    const nav = screen.getByRole('navigation', { name: 'Operação' });
    expect(within(nav).getByRole('link', { name: 'Visão geral' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Avon BR' })).toHaveAttribute(
      'href',
      '/catalogo/avon-br',
    );
    expect(
      screen.queryByRole('navigation', { name: 'Seções do catálogo' }),
    ).not.toBeInTheDocument();
  });

  it('com login, lê todas as operações e mostra o feed em cima e o catálogo embaixo', async () => {
    auth.user = { uid: 'u1', email: 'a@b.com' };
    render(<CatalogOverviewPage />);
    const feedTable = await screen.findByRole('table', { name: 'Feed do Google por operação' });
    const catalogTable = screen.getByRole('table', { name: 'Catálogo do SFCC por operação' });
    for (const op of ['natura-BR', 'avon-BR']) {
      expect(quality.readCatalogQuality).toHaveBeenCalledWith(op);
      expect(feed.readMerchantFeedSummary).toHaveBeenCalledWith(op);
    }
    // Feed antes do catálogo.
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Feed Google', 'Catálogo (SFCC)']);
    expect(feedTable.compareDocumentPosition(catalogTable)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    // Uma coluna por operação.
    expect(within(feedTable).getByRole('link', { name: 'Avon BR' })).toHaveAttribute(
      'href',
      '/catalogo/avon-br/feed-google',
    );

    // Totais, cada tag e cada regra, com link para a página de onde vêm.
    expect(within(feedTable).getByRole('link', { name: 'Erros em Natura BR: 2' })).toHaveAttribute(
      'href',
      '/catalogo/natura-br/feed-google',
    );
    expect(
      within(feedTable).getByRole('link', {
        name: 'Tags obrigatórias preenchidas em Natura BR: 87,5%',
      }),
    ).toBeInTheDocument();
    expect(within(feedTable).getByText('1/2 completas')).toBeInTheDocument();
    expect(
      within(feedTable).getByRole('link', { name: 'g:title em Natura BR: 75,0%' }),
    ).toBeInTheDocument();
    expect(
      within(feedTable).getByText('Obrigatório · pode ser preenchida no Merchant Center'),
    ).toBeInTheDocument();
    expect(
      within(feedTable).getByRole('link', { name: 'Campo obrigatório vazio em Natura BR: 1' }),
    ).toBeInTheDocument();

    expect(
      within(catalogTable).getByRole('link', { name: 'Erros em Natura BR: 2' }),
    ).toHaveAttribute('href', '/catalogo/natura-br/qualidade');
    expect(
      within(catalogTable).getByRole('link', { name: 'PDPs em Natura BR: 8' }),
    ).toHaveAttribute('href', '/catalogo/natura-br');
    expect(
      within(catalogTable).getByRole('link', { name: 'Tipo × concentração em Natura BR: 2' }),
    ).toHaveAttribute('href', '/catalogo/natura-br/qualidade');
  });

  it('sem nada publicado, avisa em cada seção', async () => {
    auth.user = { uid: 'u1', email: 'a@b.com' };
    quality.readCatalogQuality.mockResolvedValue(null);
    feed.readMerchantFeedSummary.mockResolvedValue(null);
    render(<CatalogOverviewPage />);
    expect(
      await screen.findByText(/Nenhuma operação tem análise do feed publicada/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Nenhuma operação tem validação do catálogo publicada/),
    ).toBeInTheDocument();
  });

  it('% quase completo não aparece como 100%', async () => {
    auth.user = { uid: 'u1', email: 'a@b.com' };
    const report = makeMerchantFeedReport();
    feed.readMerchantFeedSummary.mockImplementation(async (op: string) =>
      op === 'natura-BR'
        ? {
            ...report,
            totalItems: 4000,
            fields: [
              {
                tag: 'id',
                requirement: 'required',
                present: 4000,
                filled: 4000,
                empty: 0,
                distinctValues: 4000,
              },
              {
                tag: 'title',
                requirement: 'required',
                present: 4000,
                filled: 3998,
                empty: 2,
                distinctValues: 3998,
              },
            ],
          }
        : null,
    );
    render(<CatalogOverviewPage />);
    expect(
      await screen.findByRole('link', {
        name: 'Tags obrigatórias preenchidas em Natura BR: 99,9%',
      }),
    ).not.toHaveClass('text-success');
  });

  it('uma leitura que falha não derruba as outras: avisa qual e mostra o resto', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    auth.user = { uid: 'u1', email: 'a@b.com' };
    feed.readMerchantFeedSummary.mockImplementation(async (op: string) => {
      if (op === 'avon-BR') {
        throw new Error('permission-denied');
      }
      return makeMerchantFeedReport();
    });
    render(<CatalogOverviewPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar: Feed Google Avon BR',
    );
    const feedTable = screen.getByRole('table', { name: 'Feed do Google por operação' });
    expect(
      within(feedTable).getByRole('link', { name: 'Erros em Natura BR: 2' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('table', { name: 'Catálogo do SFCC por operação' }),
    ).toBeInTheDocument();
  });

  it('mostra erro quando todas as leituras falham', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    auth.user = { uid: 'u1', email: 'a@b.com' };
    quality.readCatalogQuality.mockRejectedValue(new Error('permission-denied'));
    feed.readMerchantFeedSummary.mockRejectedValue(new Error('permission-denied'));
    render(<CatalogOverviewPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar o resumo das operações',
    );
  });
});
