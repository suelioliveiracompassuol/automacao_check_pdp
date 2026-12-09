import { describe, it, expect } from 'vitest';
import {
  requirementLabel,
  requirementLevel,
  DEFAULT_FEED_FILTERS,
  feedIssuesToCsv,
  fieldsToCsv,
  fillRate,
  filterFeedIssues,
  flattenIssues,
  groupIssuesByItem,
  itemUrl,
  summarizeFeed,
} from '../merchant-feed';
import { makeMerchantFeedReport, makeMerchantFeedReportWithOpportunities } from '@/test/fixtures';

describe('merchant-feed', () => {
  it('monta o link da PDP pelo id, ou usa o link do feed quando ele é o problema', () => {
    const report = makeMerchantFeedReport();
    expect(itemUrl(report, 'NATBRA-1')).toBe('https://www.natura.com.br/p/produto/NATBRA-1');
    expect(itemUrl(report, 'NATBRA-3')).toBe('https://www.natura.com.br/p/x/OUTRO');
    expect(itemUrl(report, '(sem id, item 9)')).toBeNull();
    expect(itemUrl(makeMerchantFeedReport({ storeLink: undefined }), 'NATBRA-1')).toBeNull();
  });

  it('achata os problemas com erros primeiro e o detalhe de cada item', () => {
    const issues = flattenIssues(makeMerchantFeedReport());
    expect(issues.map((i) => `${i.severity}:${i.id}`)).toEqual([
      'error:NATBRA-1',
      'error:NATBRA-3',
      'warning:NATBRA-PAI2',
    ]);
    expect(issues[1]).toMatchObject({
      detail: 'fora de https://www.natura.com.br',
      ruleLabel: 'Link do produto',
    });
    expect(issues[0].detail).toBeUndefined();
  });

  it('item ausente do mapa vira fora de estoque sem título', () => {
    const report = makeMerchantFeedReport({ items: {} });
    expect(flattenIssues(report)[0]).toMatchObject({ title: '', inStock: false });
  });

  it('filtra por estoque, severidade, regra e busca sem acento', () => {
    const issues = flattenIssues(makeMerchantFeedReport());
    const f = (patch: Partial<typeof DEFAULT_FEED_FILTERS>) =>
      filterFeedIssues(issues, { ...DEFAULT_FEED_FILTERS, ...patch }).map((i) => i.id);
    expect(f({})).toHaveLength(3);
    expect(f({ onlyInStock: true })).toEqual(['NATBRA-1', 'NATBRA-3']);
    expect(f({ severity: 'warning' })).toEqual(['NATBRA-PAI2']);
    expect(f({ rule: 'linkMismatch' })).toEqual(['NATBRA-3']);
    expect(f({ query: 'mamae' })).toEqual(['NATBRA-3']);
    expect(f({ query: '160 caracteres' })).toEqual(['NATBRA-PAI2']);
  });

  it('resume o feed todo e só o que está em estoque', () => {
    const report = makeMerchantFeedReport();
    expect(summarizeFeed(report, false)).toMatchObject({
      totalItems: 4,
      errors: 2,
      warnings: 1,
      itemsWithErrors: 2,
      cleanItems: 1,
    });
    const inStock = summarizeFeed(report, true);
    expect(inStock).toMatchObject({
      totalItems: 3,
      warnings: 0,
      itemsWithErrors: 2,
      cleanItems: 1,
    });
    expect(inStock.rules.map((r) => r.count)).toEqual([1, 1, 0, 0]);
  });

  it('níveis de exigência do Google: Obrigatório, Depende e Opcional', () => {
    expect(requirementLevel('required')).toBe('required');
    expect(requirementLevel('merchantCenter')).toBe('required');
    expect(requirementLevel('dependent')).toBe('dependent');
    expect(requirementLevel('optional')).toBe('optional');
    // Análises publicadas antes da mudança.
    expect(requirementLevel('recommended')).toBe('dependent');
    expect(requirementLabel('merchantCenter')).toBe('Obrigatório');
    expect(requirementLabel('dependent')).toBe('Depende');
  });

  it('percentual de preenchimento', () => {
    const [, title] = makeMerchantFeedReport().fields;
    expect(fillRate(title, 4)).toBe(75);
    expect(fillRate(title, 0)).toBe(0);
  });

  it('CSV da tabela de campos no formato da planilha', () => {
    const csv = fieldsToCsv(makeMerchantFeedReport());
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe(
      '"Campo";"Exigência";"Presentes na tag";"Preenchidos";"Vazios/ausentes";"% preenchido";"Valores distintos";"Observação"',
    );
    expect(lines[2]).toBe('"g:title";"Obrigatório";"4";"3";"1";"75%";"3";""');
    expect(lines[3]).toBe(
      '"g:brand";"Obrigatório";"4";"0";"4";"0%";"0";"Vai vazio no arquivo; pode estar sendo preenchido no Google Merchant Center."',
    );
    expect(lines.at(-1)).toBe('"Total de itens";"4"');
  });

  it('CSV dos problemas', () => {
    const csv = feedIssuesToCsv(flattenIssues(makeMerchantFeedReport({ storeLink: undefined })));
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[2]).toBe(
      '"NATBRA-3";"Shampoo Mamãe e Bebê";"erro";"Link do produto";"fora de https://www.natura.com.br";"sim";"https://www.natura.com.br/p/x/OUTRO"',
    );
    expect(lines[3]).toBe(
      '"NATBRA-PAI2";"Corretivo Una";"alerta";"Título com mais de 150 caracteres";"160 caracteres";"não";""',
    );
  });
});

describe('merchant-feed: oportunidades do Google', () => {
  it('oportunidades vêm por último, não contam como erro/alerta nem como item com problema', () => {
    const report = makeMerchantFeedReportWithOpportunities();
    const issues = flattenIssues(report);
    expect(issues.slice(-3).map((i) => `${i.severity}:${i.id}`)).toEqual([
      'opportunity:NATBRA-4',
      'opportunity:NATBRA-PAI2',
      'opportunity:NATBRA-1',
    ]);
    const summary = summarizeFeed(report, false);
    expect(summary).toMatchObject({ errors: 2, warnings: 1, opportunities: 3, cleanItems: 1 });
    expect(feedIssuesToCsv(issues).split('\r\n').at(-1)).toContain('"oportunidade"');
  });

  it('% atual sobre o feed todo, só em estoque, imagens não medidas e rodada sem medição', () => {
    const report = makeMerchantFeedReportWithOpportunities();
    const rule = (onlyInStock: boolean, key: string, r = report) =>
      summarizeFeed(r, onlyInStock).rules.find((x) => x.key === key)!;
    // 4 itens, 3 abaixo.
    expect(rule(false, 'descriptionLength').rate).toBe(25);
    // 3 em estoque, 2 abaixo (NATBRA-PAI2 está fora de estoque).
    expect(rule(true, 'descriptionLength').rate).toBeCloseTo(33.33, 1);
    expect(rule(false, 'imageQuality').rate).toBeNull();
    const measured = makeMerchantFeedReport({
      rules: [{ ...report.rules.at(-1)!, skipped: undefined, ids: ['NATBRA-1'], evaluated: 2 }],
    });
    expect(rule(false, 'imageQuality', measured).rate).toBe(50);
    expect(rule(true, 'imageQuality', measured).rate).toBeCloseTo(66.67, 1);
    expect(rule(false, 'linkMismatch').rate).toBeUndefined();
  });
});

describe('groupIssuesByItem', () => {
  it('junta os problemas do mesmo item, na ordem do primeiro problema', () => {
    const items = groupIssuesByItem(flattenIssues(makeMerchantFeedReportWithOpportunities()));
    expect(items.map((i) => i.id)).toEqual(['NATBRA-1', 'NATBRA-3', 'NATBRA-PAI2', 'NATBRA-4']);
    expect(items[0].problems.map((p) => p.rule)).toEqual(['missingRequired', 'descriptionLength']);
    expect(items[0]).toMatchObject({ title: 'Batom Matte Faces', inStock: true });
    expect(groupIssuesByItem([])).toEqual([]);
  });
});
