import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import {
  CATALOG_EXPORT_COLUMNS,
  catalogExportColumns,
  catalogExportFileName,
  catalogExportRows,
} from '../catalog-export';
import { makeCatalogProduct } from '@/test/fixtures';
import type { CatalogSnapshot } from '../types';

const BASE = '2026-10-30T10:00:00.000Z';

describe('catalogExportRows', () => {
  it('uma linha por PDP com todas as colunas, números como número', () => {
    const [row] = catalogExportRows(
      [
        makeCatalogProduct({
          sku: 'NATBRA-2',
          productId: 'NATBRA-PAI1',
          isVariant: true,
          brand: 'Una',
          primaryCategory: 'hidratante',
          categoryId: 'corpo-e-banho',
          category: 'corpo e banho',
          firstSeenAt: '2026-11-02T10:00:00.000Z',
        }),
      ],
      BASE,
    );
    expect(row).toHaveLength(CATALOG_EXPORT_COLUMNS.length);
    expect(row.slice(0, 4)).toEqual(['NATBRA-2', 'NATBRA-PAI1', 'Produto', 'Una']);
    expect(row.slice(4, 7)).toEqual(['hidratante', 'corpo-e-banho', 'corpo e banho']);
    expect(row[8]).toBe('Variação');
    expect(row.slice(9, 16)).toEqual(['Sim', 10, 100, 80, 4.5, 'Sim', '2026-11-02']);
  });

  it('campos ausentes ficam vazios, não "undefined"', () => {
    const [row] = catalogExportRows(
      [makeCatalogProduct({ stock: null, salePrice: null, isBundle: true })],
      BASE,
    );
    expect(row).not.toContain(undefined);
    expect(row[8]).toBe('Kit');
    expect(row[10]).toBeNull();
    expect(row[14]).toBe('Não');
  });

  it('gera uma planilha que o exceljs relê', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Catálogo');
    sheet.columns = CATALOG_EXPORT_COLUMNS.map(({ header }) => ({ header }));
    sheet.addRows(catalogExportRows([makeCatalogProduct()], BASE));
    const reread = new ExcelJS.Workbook();
    await reread.xlsx.load(await workbook.xlsx.writeBuffer());
    expect(reread.getWorksheet('Catálogo')?.getRow(2).getCell(1).value).toBe('NATBRA-1');
  });
});

describe('Excel sem estoque (snapshot publicado)', () => {
  it('tira a coluna Estoque do cabeçalho e das linhas, mantendo o alinhamento', () => {
    const columns = catalogExportColumns(false);
    expect(columns.map((c) => c.header)).not.toContain('Estoque');
    const [row] = catalogExportRows([makeCatalogProduct({ stock: 99 })], BASE, false);
    expect(row).toHaveLength(columns.length);
    expect(row).not.toContain(99);
    const price = columns.findIndex((c) => c.header === 'Preço de');
    expect(row[price]).toBe(100);
  });
});

describe('catalogExportFileName', () => {
  const snapshot = {
    operation: 'natura-BR',
    fetchedAt: '2026-12-03T14:20:28.758Z',
  } as CatalogSnapshot;
  it('leva operação e data do download, e marca quando filtrado', () => {
    expect(catalogExportFileName(snapshot, false)).toBe('catalogo-natura-BR-2026-12-03.xlsx');
    expect(catalogExportFileName(snapshot, true)).toBe(
      'catalogo-natura-BR-2026-12-03-filtrado.xlsx',
    );
  });
});
