import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { coveragePct, groupByBlock, ProfileCoveragePanel } from '../catalog/profile-coverage-panel';
import { makeProfileQuestion } from '@/test/fixtures';

const coverage = () => ({
  questions: [
    makeProfileQuestion(),
    makeProfileQuestion({
      key: 'faceAge',
      block: 'Rosto',
      label: 'faixa etária',
      question: 'qual é a sua faixa de idade?',
      answers: ['18 a 24', '60 ou mais'],
      universeLabel: 'rosto',
      universe: 57,
      fields: [
        { column: 'Gama Edad', filled: 54, empty: 3, values: [{ value: '18+', count: 54 }] },
      ],
    }),
  ],
});

describe('ProfileCoveragePanel', () => {
  it('quadro geral: uma linha por pergunta e campo sugerido, com preenchidos e vazios', () => {
    render(<ProfileCoveragePanel coverage={coverage()} />);
    const table = within(screen.getByRole('table', { name: 'Perguntas e campos sugeridos' }));
    const rows = table.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Cabelosquímica');
    expect(rows[0]).toHaveTextContent('Treatment Typecabelos (228)16068');
    expect(rows[1]).toHaveTextContent('Hair Type');
    expect(rows[2]).toHaveTextContent('Rostofaixa etáriaGama Edadrosto (57)54394,7%');
    expect(table.getByRole('link', { name: 'Gama Edad' })).toHaveAttribute(
      'href',
      '#profile-faceAge-Gama-Edad',
    );
  });

  it('agrupa as perguntas por bloco, na ordem do formulário', () => {
    render(<ProfileCoveragePanel coverage={coverage()} />);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Cabelos',
      'Rosto',
    ]);
    expect(groupByBlock(coverage().questions).map(([block]) => block)).toEqual([
      'Cabelos',
      'Rosto',
    ]);
  });

  it('cada campo lista os valores do cadastro com a linha de vazios no topo', () => {
    render(<ProfileCoveragePanel coverage={coverage()} />);
    const card = within(screen.getByRole('article', { name: 'química' }));
    expect(card.getByText(/Respostas: sim · não/)).toHaveTextContent('cabelos (228 disponíveis)');
    const field = within(card.getByRole('region', { name: 'química: Hair Type' }));
    const rows = field.getAllByRole('row').slice(1);
    expect(rows.map((r) => r.textContent)).toEqual([
      '(vazio)2611,4%',
      'todos os tipos de cabelos12554,8%',
      'para cabelos com coloração73,1%',
    ]);
  });

  it('campo já mostrado na mesma categoria não repete a tabela, só aponta para ela', () => {
    const hairType = makeProfileQuestion({
      key: 'hairType',
      label: 'tipo de cabelo',
      fields: [makeProfileQuestion().fields[1]],
    });
    render(<ProfileCoveragePanel coverage={{ questions: [hairType, makeProfileQuestion()] }} />);
    expect(screen.getByRole('region', { name: 'tipo de cabelo: Hair Type' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'química: Hair Type' })).not.toBeInTheDocument();
    const chemistry = within(screen.getByRole('article', { name: 'química' }));
    expect(chemistry.getByRole('region', { name: 'química: Treatment Type' })).toBeInTheDocument();
    expect(chemistry.getByRole('link', { name: 'valores em “tipo de cabelo”' })).toHaveAttribute(
      'href',
      '#profile-hairType-Hair-Type',
    );
    expect(screen.getAllByText('todos os tipos de cabelos')).toHaveLength(1);
  });

  it('mesmo campo e mesmo nome de recorte com outros produtos mostra as duas tabelas', () => {
    const hairType = makeProfileQuestion({
      key: 'hairType',
      label: 'tipo de cabelo',
      fields: [makeProfileQuestion().fields[1]],
    });
    const otherProducts = makeProfileQuestion({
      universe: 30,
      fields: [{ ...makeProfileQuestion().fields[1], filled: 20, empty: 10 }],
    });
    render(<ProfileCoveragePanel coverage={{ questions: [hairType, otherProducts] }} />);
    expect(screen.getByRole('region', { name: 'tipo de cabelo: Hair Type' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'química: Hair Type' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /valores em/ })).not.toBeInTheDocument();
  });

  it('porcentagem com recorte vazio não divide por zero', () => {
    expect(coveragePct(0, 0)).toBe('0%');
    expect(coveragePct(1, 3)).toBe('33,3%');
  });
});
