import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { CATALOG_PAGE_SIZE, CatalogTable } from '../catalog/catalog-table';
import { makeCatalogProduct } from '@/test/fixtures';
import { downloadCatalogXlsx } from '@/lib/catalog-export';

vi.mock('@/lib/catalog-export', () => ({ downloadCatalogXlsx: vi.fn() }));
import type { CatalogSnapshot } from '@/lib/types';

const BASE = '2026-10-30T10:00:00.000Z';

function makeSnapshot(products: CatalogSnapshot['products']): CatalogSnapshot {
  return {
    operation: 'natura-BR',
    fetchedAt: '2026-10-31T10:00:00.000Z',
    baselineAt: BASE,
    source: { file: 'catalog.psv', rows: products.length },
    products,
  };
}

const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);

describe('CatalogTable', () => {
  it('miniatura pede ao SFCC a imagem já no tamanho exibido; só as primeiras linhas sem lazy', () => {
    const products = Array.from({ length: 6 }, (_, i) =>
      makeCatalogProduct({
        sku: `NATBRA-${100 - i}`,
        image: `https://production.na01.natura.com/on/demandware.static/-/Sites-natura-br-storefront-catalog/default/x/Produtos/NATBRA-${100 - i}_1.jpg`,
      }),
    );
    const { container } = render(<CatalogTable snapshot={makeSnapshot(products)} />);
    const imgs = [...container.querySelectorAll('img')];
    const [first] = imgs;
    expect(first).toHaveAttribute('width', '48');
    expect(first.getAttribute('src')).toContain('/dw/image/v2/BFKR_PRD/on/demandware.static/');
    expect(first.getAttribute('src')).toContain('sw=96');
    expect(first.getAttribute('srcset')).toMatch(/sw=48&q=75 1x, .*sw=96&q=75 2x/);
    expect(imgs.map((img) => img.getAttribute('loading'))).toEqual([
      null,
      null,
      null,
      null,
      'lazy',
      'lazy',
    ]);
  });

  it('lista os PDPs com link, preço e status, marcando os novos', () => {
    render(
      <CatalogTable
        snapshot={makeSnapshot([
          makeCatalogProduct({ sku: 'NATBRA-1', name: 'Antigo', available: false }),
          makeCatalogProduct({
            sku: 'NATBRA-2',
            name: 'Lançamento',
            firstSeenAt: '2026-10-31T10:00:00.000Z',
          }),
        ])}
      />,
    );
    const [first, second] = rows();
    expect(within(first).getByText('Lançamento')).toBeInTheDocument();
    expect(within(first).getByText(/novo/)).toBeInTheDocument();
    expect(within(first).getByRole('link', { name: /NATBRA-2/ })).toHaveAttribute(
      'href',
      'https://www.natura.com.br/p/produto/NATBRA-2',
    );
    expect(within(second).queryByText(/novo/)).not.toBeInTheDocument();
    expect(within(second).getByText('Indisponível')).toBeInTheDocument();
  });

  it('filtra por busca e por "Só novos"', async () => {
    const user = userEvent.setup();
    render(
      <CatalogTable
        snapshot={makeSnapshot([
          makeCatalogProduct({ sku: 'NATBRA-1', name: 'Kaiak' }),
          makeCatalogProduct({ sku: 'NATBRA-2', name: 'Ekos' }),
        ])}
      />,
    );
    await user.type(screen.getByRole('searchbox', { name: /buscar/i }), 'kaiak');
    expect(rows()).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Só novos' }));
    expect(screen.getByText('Nenhum produto novo desde o primeiro download.')).toBeInTheDocument();
  });

  it('mostra as linhas aos poucos', async () => {
    const user = userEvent.setup();
    const products = Array.from({ length: CATALOG_PAGE_SIZE + 5 }, (_, i) =>
      makeCatalogProduct({ sku: `NATBRA-${i + 1}` }),
    );
    render(<CatalogTable snapshot={makeSnapshot(products)} />);
    expect(rows()).toHaveLength(CATALOG_PAGE_SIZE);
    await user.click(screen.getByRole('button', { name: /mostrar mais \(5 restantes\)/i }));
    expect(rows()).toHaveLength(CATALOG_PAGE_SIZE + 5);
  });

  it('baixa o Excel com o catálogo todo ou só com o que passa nos filtros', async () => {
    const user = userEvent.setup();
    const download = vi.mocked(downloadCatalogXlsx);
    download.mockResolvedValue();
    const snapshot = makeSnapshot([
      makeCatalogProduct({ sku: 'NATBRA-1', available: false }),
      makeCatalogProduct({ sku: 'NATBRA-2' }),
    ]);
    render(<CatalogTable snapshot={snapshot} />);

    await user.click(screen.getByRole('button', { name: 'Baixar Excel' }));
    expect(download).toHaveBeenLastCalledWith(snapshot, expect.any(Array), false);
    expect(download.mock.lastCall?.[1]).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Disponíveis' }));
    await user.click(screen.getByRole('button', { name: 'Baixar Excel (filtrado)' }));
    expect(download.mock.lastCall?.[1].map((p) => p.sku)).toEqual(['NATBRA-2']);
    expect(download.mock.lastCall?.[2]).toBe(true);
  });

  it('avisa quando não consegue gerar o Excel', async () => {
    const user = userEvent.setup();
    vi.mocked(downloadCatalogXlsx).mockRejectedValueOnce(new Error('boom'));
    render(<CatalogTable snapshot={makeSnapshot([makeCatalogProduct()])} />);
    await user.click(screen.getByRole('button', { name: 'Baixar Excel' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível gerar o Excel.');
  });

  it('mostra categoria primária, ID e nome da categoria e a nota; busca também pelas categorias', async () => {
    const user = userEvent.setup();
    render(
      <CatalogTable
        snapshot={makeSnapshot([
          makeCatalogProduct({
            sku: 'NATBRA-1',
            primaryCategory: 'hidratante',
            categoryId: 'corpo-e-banho',
            category: 'corpo e banho',
            rating: 4.5,
          }),
          makeCatalogProduct({ sku: 'NATBRA-2', rating: null }),
        ])}
      />,
    );
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers).toEqual(
      expect.arrayContaining(['Categoria primária', 'ID da categoria', 'Categoria', 'Nota']),
    );
    const [withoutCategory, withCategory] = rows(); // maior código primeiro
    expect(withCategory).toHaveTextContent('hidratante');
    expect(withCategory).toHaveTextContent('corpo-e-banho');
    expect(withCategory).toHaveTextContent('corpo e banho');
    expect(withCategory).toHaveTextContent('4,5');
    expect(within(withoutCategory).getAllByText('—').length).toBeGreaterThanOrEqual(4);

    await user.type(screen.getByRole('searchbox'), 'hidratante');
    expect(rows()).toHaveLength(1);
  });

  it('ordena ao clicar no cabeçalho e marca a direção', async () => {
    const user = userEvent.setup();
    render(
      <CatalogTable
        snapshot={makeSnapshot([
          makeCatalogProduct({ sku: 'NATBRA-1', name: 'Alto', rating: 4.9 }),
          makeCatalogProduct({ sku: 'NATBRA-2', name: 'Baixo', rating: 3.0 }),
          makeCatalogProduct({ sku: 'NATBRA-3', name: 'Sem nota', rating: null }),
        ])}
      />,
    );
    const names = () =>
      rows().map((r) => within(r).getAllByText(/Alto|Baixo|Sem nota/)[0].textContent);
    const header = () => screen.getByRole('columnheader', { name: /Nota/ });

    expect(names()).toEqual(['Sem nota', 'Baixo', 'Alto']);
    await user.click(within(header()).getByRole('button'));
    expect(header()).toHaveAttribute('aria-sort', 'ascending');
    expect(names()).toEqual(['Baixo', 'Alto', 'Sem nota']);
    expect(screen.getByText(/ordenado por nota \(crescente\)/)).toBeInTheDocument();

    await user.click(within(header()).getByRole('button'));
    expect(header()).toHaveAttribute('aria-sort', 'descending');
    expect(names()).toEqual(['Alto', 'Baixo', 'Sem nota']);

    await user.click(within(header()).getByRole('button'));
    expect(header()).toHaveAttribute('aria-sort', 'none');
    expect(names()).toEqual(['Sem nota', 'Baixo', 'Alto']);
  });

  it('filtra por categoria, categoria primária, marca e nota, e limpa os filtros', async () => {
    const user = userEvent.setup();
    render(
      <CatalogTable
        snapshot={makeSnapshot([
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
            primaryCategory: 'natal',
            brand: 'Ekos',
            rating: 3.0,
          }),
          makeCatalogProduct({
            sku: 'NATBRA-3',
            category: 'perfumaria',
            primaryCategory: 'feminino',
            brand: 'Ekos',
            rating: null,
          }),
        ])}
      />,
    );
    const category = screen.getByRole('combobox', { name: 'Categoria' });
    const primary = screen.getByRole('combobox', { name: 'Categoria primária' });
    expect(within(category).getByRole('option', { name: 'perfumaria (2)' })).toBeInTheDocument();

    await user.selectOptions(category, 'perfumaria');
    expect(rows()).toHaveLength(2);
    // a categoria primária só oferece o que existe na categoria escolhida
    expect(within(primary).queryByRole('option', { name: /natal/ })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Marca' }), 'Ekos');
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('NATBRA-3');

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Nota' }), 'below4');
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('NATBRA-2');
  });

  it('snapshot publicado (sem estoque) não mostra a coluna Estoque', () => {
    const { stock: _stock, ...withoutStock } = makeCatalogProduct({ sku: 'NATBRA-1' });
    void _stock;
    render(<CatalogTable snapshot={makeSnapshot([withoutStock])} />);
    expect(screen.queryByRole('columnheader', { name: /Estoque/ })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Nota/ })).toBeInTheDocument();
  });

  it('snapshot local (com estoque) mostra a coluna Estoque', () => {
    render(<CatalogTable snapshot={makeSnapshot([makeCatalogProduct({ stock: 1234 })])} />);
    expect(screen.getByRole('columnheader', { name: /Estoque/ })).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent('1.234');
  });
});
