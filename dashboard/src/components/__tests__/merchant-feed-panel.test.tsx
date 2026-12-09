import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { FEED_PAGE_SIZE, MerchantFeedPanel } from '../catalog/merchant-feed-panel';
import { makeMerchantFeedReport, makeMerchantFeedReportWithOpportunities } from '@/test/fixtures';

const issuesRegion = () => within(screen.getByRole('region', { name: 'Itens com problema' }));
const issueTable = () =>
  within(screen.getByRole('region', { name: 'Itens com problema' }).querySelector('table')!);
const issueRows = () => issueTable().getAllByRole('row').slice(1);

describe('MerchantFeedPanel', () => {
  it('mostra o resumo e a tabela de preenchimento por campo', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReport()} />);
    const summary = within(screen.getByRole('region', { name: 'Resumo do feed' }));
    expect(summary.getByText('Itens no feed').nextSibling).toHaveTextContent('4');
    expect(summary.getByText('3 em estoque')).toBeInTheDocument();
    expect(summary.getByText('Itens com erro').nextSibling).toHaveTextContent('2');
    expect(summary.getByText('Itens sem problema').nextSibling).toHaveTextContent('1');

    const fields = within(screen.getByRole('region', { name: 'Preenchimento por campo' }));
    const title = fields.getByText('g:title').closest('tr')!;
    expect(title).toHaveTextContent('Obrigatório');
    expect(within(title).getByText('75,0%')).toHaveClass('text-alert-dark');
    // Marca vazia no arquivo é esperada (preenchida no Merchant Center): neutra, não vermelha.
    const brand = fields.getByText('g:brand').closest('tr')!;
    expect(brand).toHaveTextContent('Obrigatório');
    expect(brand).toHaveTextContent(
      'Vai vazio no arquivo; pode estar sendo preenchido no Google Merchant Center.',
    );
    expect(within(brand).getByText('0,0%')).toHaveClass('text-medium-emphasis');
    expect(fields.getByText('473')).toBeInTheDocument();
    expect(fields.getByText('Total de itens').closest('tr')).toHaveTextContent('4');
  });

  it('mostra a exigência com os ícones e a legenda do Google', () => {
    const { container } = render(<MerchantFeedPanel report={makeMerchantFeedReport()} />);
    const legend = screen.getByRole('list', { name: 'Níveis de exigência do Google' });
    expect(within(legend).getByText('Depende')).toBeInTheDocument();
    expect(legend).toHaveTextContent(/dependendo do produto ou dos países/);
    const levels = [...container.querySelectorAll('tbody svg[data-level]')].map((svg) =>
      svg.getAttribute('data-level'),
    );
    // id, title, brand (Merchant Center), gtin, google_product_category, sale_price
    expect(levels.slice(0, 6)).toEqual([
      'required',
      'required',
      'required',
      'dependent',
      'optional',
      'optional',
    ]);
  });

  it('explica como o arquivo é montado, em linguagem simples, numa aba separada da análise', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReport()} />);
    // A análise abre primeiro; a explicação fica na outra aba.
    expect(screen.getByRole('tab', { name: 'Análise do feed' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByRole('region', { name: 'Como o arquivo é montado' })).toBeNull();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Como o arquivo é montado' }));
    expect(screen.queryByRole('region', { name: 'Itens com problema' })).toBeNull();
    // O resumo (total de itens) continua visível nas duas abas.
    expect(screen.getByRole('region', { name: 'Resumo do feed' })).toBeInTheDocument();
    const sources = within(screen.getByRole('region', { name: 'Como o arquivo é montado' }));
    expect(sources.getByText(/entra como produto "pai"/)).toBeInTheDocument();
    const images = sources.getByText('g:additional_image_link').closest('tr')!;
    expect(images).toHaveTextContent('Somente a segunda foto do produto.');
    expect(sources.getByText('custom.natg_friendlyName').closest('tr')).toHaveTextContent(
      'g:title',
    );
    expect(sources.getByText('custom.natg_gtin').closest('tr')).toHaveTextContent('g:gtin');
    expect(sources.getByText('g:condition').closest('tr')).toHaveTextContent('—');
  });

  it('"como o arquivo é montado" usa os exemplos e a marca de cada operação', () => {
    const report = makeMerchantFeedReport();
    const avon = makeMerchantFeedReport({
      operation: 'avon-BR',
      fields: report.fields.map((f) =>
        f.tag === 'brand'
          ? {
              ...f,
              filled: 4,
              empty: 0,
              distinctValues: 1,
              topValue: { value: 'Avon Brazil', count: 4 },
            }
          : f,
      ),
    });
    const { unmount } = render(<MerchantFeedPanel report={avon} />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Como o arquivo é montado' }));
    let sources = within(screen.getByRole('region', { name: 'Como o arquivo é montado' }));
    expect(sources.getByText('g:id').closest('tr')).toHaveTextContent('AVNBRA-271285');
    expect(sources.getByText('g:id').closest('tr')).toHaveTextContent('código curto, sem PAI');
    expect(sources.getByText('g:brand').closest('tr')).toHaveTextContent(
      'Vai "Avon Brazil" em todos os itens.',
    );
    unmount();

    render(<MerchantFeedPanel report={report} />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Como o arquivo é montado' }));
    sources = within(screen.getByRole('region', { name: 'Como o arquivo é montado' }));
    expect(sources.getByText('g:id').closest('tr')).toHaveTextContent('NATBRA-PAI243260');
    expect(sources.getByText('g:brand').closest('tr')).toHaveTextContent('Vai vazio no arquivo');
    expect(sources.getByText('g:custom_label_0').closest('tr')).toHaveTextContent('Tododia, Una');
  });

  it('operação sem exemplos cadastrados mostra o texto sem exemplos', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReport({ operation: 'natura-AR' })} />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Como o arquivo é montado' }));
    const sources = within(screen.getByRole('region', { name: 'Como o arquivo é montado' }));
    expect(sources.getByText('g:id').closest('tr')).toHaveTextContent('Código do produto no site.');
    expect(sources.getByText('g:custom_label_0').closest('tr')).toHaveTextContent(
      'Linha do produto.',
    );
  });

  it('rodapé com a documentação do Google para cada campo enviado', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReport()} />);
    const refs = within(screen.getByRole('contentinfo'));
    expect(refs.getByRole('link', { name: /Especificação dos dados do produto/ })).toHaveAttribute(
      'href',
      'https://support.google.com/merchants/answer/7052112?hl=pt-BR',
    );
    expect(refs.getByRole('link', { name: /g:gtin/ })).toHaveAttribute(
      'href',
      'https://support.google.com/merchants/answer/6324461?hl=pt-BR',
    );
    expect(refs.getAllByRole('link')).toHaveLength(15);
  });

  it('lista os problemas com link da PDP, detalhe e estoque', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReport()} />);
    expect(issueRows()).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'NATBRA-1' })).toHaveAttribute(
      'href',
      'https://www.natura.com.br/p/produto/NATBRA-1',
    );
    expect(screen.getByText('fora de https://www.natura.com.br')).toBeInTheDocument();
    expect(screen.getByText('fora de estoque')).toBeInTheDocument();
  });

  it('item sem link mostra só o id', () => {
    render(
      <MerchantFeedPanel report={makeMerchantFeedReport({ storeLink: undefined, items: {} })} />,
    );
    expect(screen.queryByRole('link', { name: 'NATBRA-1' })).not.toBeInTheDocument();
    expect(issueTable().getAllByText('NATBRA-1')[0]).toBeInTheDocument();
  });

  it('clicar numa regra filtra a lista e "mostrar todas" desfaz; regra limpa fica desabilitada', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReport()} />);
    expect(screen.getByRole('button', { name: /GTIN inválido/ })).toBeDisabled();
    const card = screen.getByRole('button', { name: /Título com mais de 150/ });
    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'true');
    expect(issueRows()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar todas as regras' }));
    expect(issueRows()).toHaveLength(3);
  });

  it('filtra por estoque, severidade e busca', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReport()} />);
    fireEvent.click(issuesRegion().getByRole('button', { name: 'Só em estoque' }));
    expect(issueRows()).toHaveLength(2);
    fireEvent.click(issuesRegion().getByRole('button', { name: 'Feed todo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Alertas' }));
    expect(issueRows()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    fireEvent.change(screen.getByPlaceholderText('g:id, título ou detalhe'), {
      target: { value: 'nada disso' },
    });
    expect(screen.getByText('Nenhum problema com esses filtros.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }));
    expect(issueRows()).toHaveLength(3);
  });

  it('exporta campos e problemas em CSV', () => {
    const createObjectURL = vi.fn(() => 'blob:x');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<MerchantFeedPanel report={makeMerchantFeedReport()} />);
    for (const button of screen.getAllByRole('button', { name: /Exportar CSV/ })) {
      fireEvent.click(button);
    }
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(click).toHaveBeenCalledTimes(2);
    click.mockRestore();
  });

  it('pagina a lista', () => {
    const ids = Array.from({ length: FEED_PAGE_SIZE + 5 }, (_, i) => `NATBRA-${i}`);
    const report = makeMerchantFeedReport();
    render(<MerchantFeedPanel report={{ ...report, rules: [{ ...report.rules[0], ids }] }} />);
    expect(issueRows()).toHaveLength(FEED_PAGE_SIZE);
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar mais (5 restantes)' }));
    expect(issueRows()).toHaveLength(FEED_PAGE_SIZE + 5);
  });
});

describe('MerchantFeedPanel: oportunidades do Google', () => {
  it('mostra as oportunidades como cards das regras, com % atual e benchmark', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReportWithOpportunities()} />);
    const rules = within(
      screen.getByRole('region', { name: 'Regras e oportunidades do Merchant Center' }),
    );
    const desc = rules.getByText('Descrição com menos de 500 caracteres').closest('button')!;
    expect(desc).toHaveTextContent('3');
    expect(desc).toHaveTextContent('atual 25,0% · benchmark do Google 80%');
    expect(desc).toHaveTextContent('Oportunidade do Google');
    expect(within(desc).getByLabelText('Oportunidade')).toBeInTheDocument();
    const image = rules.getByText('Imagem principal menor que 1500×1500').closest('button')!;
    expect(image).toHaveTextContent('não medido nesta rodada');
    expect(image).toBeDisabled();
  });

  it('não conta item só abaixo de uma oportunidade como problema e filtra as oportunidades', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReportWithOpportunities()} />);
    // NATBRA-4 só está abaixo da descrição: segue entre os itens sem problema.
    const summary = within(screen.getByRole('region', { name: 'Resumo do feed' }));
    expect(summary.getByText('Itens sem problema').nextSibling).toHaveTextContent('1');
    fireEvent.click(issuesRegion().getByRole('button', { name: 'Oportunidades' }));
    expect(issueRows()).toHaveLength(3);
    expect(issueRows()[0]).toHaveTextContent('Oportunidade');
    expect(issueRows()[0]).toHaveTextContent('480 caracteres');
  });

  it('mostra os vários problemas do mesmo SKU numa linha só', () => {
    render(<MerchantFeedPanel report={makeMerchantFeedReportWithOpportunities()} />);
    // NATBRA-1, NATBRA-3, NATBRA-PAI2 e NATBRA-4: 6 problemas em 4 itens.
    expect(issueRows()).toHaveLength(4);
    expect(issuesRegion().getByText(/4 item\(ns\) · 6\s+problema\(s\)/)).toBeInTheDocument();
    const row = issueRows()[0];
    expect(within(row).getByRole('link', { name: 'NATBRA-1' })).toBeInTheDocument();
    expect(within(row).getAllByRole('listitem')).toHaveLength(2);
    expect(row).toHaveTextContent('Erro');
    expect(row).toHaveTextContent('0 caracteres');
  });
});
