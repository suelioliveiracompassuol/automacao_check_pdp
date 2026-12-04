import { hasStock, isNewProduct } from './catalog';
import type { CatalogProduct, CatalogSnapshot } from './types';

type Cell = string | number | null;

export const CATALOG_EXPORT_COLUMNS: { header: string; width: number }[] = [
  { header: 'SKU', width: 16 },
  { header: 'Produto pai', width: 16 },
  { header: 'Nome', width: 50 },
  { header: 'Marca', width: 20 },
  { header: 'Categoria primária', width: 20 },
  { header: 'ID da categoria', width: 18 },
  { header: 'Categoria', width: 20 },
  { header: 'Tipo de produto', width: 20 },
  { header: 'Tipo', width: 10 },
  { header: 'Disponível', width: 11 },
  { header: 'Estoque', width: 10 },
  { header: 'Preço de', width: 11 },
  { header: 'Preço por', width: 11 },
  { header: 'Nota', width: 8 },
  { header: 'Novo', width: 7 },
  { header: 'Visto pela 1ª vez', width: 18 },
  { header: 'URL', width: 60 },
  { header: 'Imagem', width: 60 },
];

function kindLabel(p: CatalogProduct): string {
  if (p.isVariant) {
    return 'Variação';
  }
  return p.isBundle ? 'Kit' : 'Produto';
}

const STOCK_HEADER = 'Estoque';

/** Colunas da planilha; sem estoque no snapshot (o publicado), a coluna Estoque sai. */
export function catalogExportColumns(includeStock = true): typeof CATALOG_EXPORT_COLUMNS {
  return includeStock
    ? CATALOG_EXPORT_COLUMNS
    : CATALOG_EXPORT_COLUMNS.filter((c) => c.header !== STOCK_HEADER);
}

/** Uma linha por PDP, na mesma ordem das colunas de catalogExportColumns(includeStock). */
export function catalogExportRows(
  products: CatalogProduct[],
  baselineAt: string,
  includeStock = true,
): Cell[][] {
  const stockIndex = CATALOG_EXPORT_COLUMNS.findIndex((c) => c.header === STOCK_HEADER);
  return products.map((p) => {
    const row: Cell[] = [
      p.sku,
      p.productId,
      p.name,
      p.brand ?? '',
      p.primaryCategory ?? '',
      p.categoryId ?? '',
      p.category ?? '',
      p.productType ?? '',
      kindLabel(p),
      p.available ? 'Sim' : 'Não',
      p.stock ?? null,
      p.regularPrice,
      p.salePrice,
      p.rating,
      isNewProduct(p, baselineAt) ? 'Sim' : 'Não',
      p.firstSeenAt.slice(0, 10),
      p.url,
      p.image ?? '',
    ];
    return includeStock ? row : row.filter((_, index) => index !== stockIndex);
  });
}

export function catalogExportFileName(snapshot: CatalogSnapshot, filtered: boolean): string {
  const date = snapshot.fetchedAt.slice(0, 10);
  return `catalogo-${snapshot.operation}-${date}${filtered ? '-filtrado' : ''}.xlsx`;
}

/** Monta o .xlsx no navegador e dispara o download (exceljs só é carregado no clique). */
export async function downloadCatalogXlsx(
  snapshot: CatalogSnapshot,
  products: CatalogProduct[],
  filtered: boolean,
): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Catálogo', { views: [{ state: 'frozen', ySplit: 1 }] });
  const includeStock = hasStock(snapshot);
  const columns = catalogExportColumns(includeStock);
  sheet.columns = columns.map(({ header, width }) => ({ header, width }));
  sheet.getRow(1).font = { bold: true };
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };
  sheet.addRows(catalogExportRows(products, snapshot.baselineAt, includeStock));
  for (const header of ['Preço de', 'Preço por']) {
    const column = columns.findIndex((c) => c.header === header) + 1;
    sheet.getColumn(column).numFmt = '"R$" #,##0.00';
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = catalogExportFileName(snapshot, filtered);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
