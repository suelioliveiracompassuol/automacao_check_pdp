import { describe, it, expect } from 'vitest';
import { makeMerchantFeedReport } from '@/test/fixtures';
import { feedFieldSources } from '../merchant-feed-sources';
import type { FeedFieldStats } from '../types';

function brandNoteOf(brand: Partial<FeedFieldStats>) {
  const report = makeMerchantFeedReport();
  const withBrand = {
    ...report,
    fields: report.fields.map((f) => (f.tag === 'brand' ? { ...f, ...brand } : f)),
  };
  return feedFieldSources(withBrand).find((f) => f.tags === 'g:brand')?.note;
}

describe('feedFieldSources: marca', () => {
  it('vazia no arquivo: pode vir do Merchant Center', () => {
    expect(brandNoteOf({ filled: 0, empty: 4, distinctValues: 0, topValue: undefined })).toBe(
      'Vai vazio no arquivo; pode estar sendo preenchido no Google Merchant Center.',
    );
  });

  it('um valor só em todos os itens', () => {
    expect(
      brandNoteOf({
        filled: 4,
        empty: 0,
        distinctValues: 1,
        topValue: { value: 'Avon', count: 4 },
      }),
    ).toBe('Vai "Avon" em todos os itens.');
  });

  it('marcas misturadas ou itens sem marca: não diz "em todos", mostra o mais comum', () => {
    expect(
      brandNoteOf({
        filled: 6200,
        empty: 0,
        distinctValues: 2,
        topValue: { value: 'Natura', count: 4000 },
      }),
    ).toBe('O valor mais comum é "Natura" (4.000 de 6.200 itens).');
    expect(
      brandNoteOf({
        filled: 3,
        empty: 1,
        distinctValues: 1,
        topValue: { value: 'Avon', count: 3 },
      }),
    ).toBe('O valor mais comum é "Avon" (3 de 4 itens).');
  });
});
