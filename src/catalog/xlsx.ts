import ExcelJS from "exceljs";

/** Excel refuses cells longer than this (descriptions in the feed can get close). */
export const EXCEL_MAX_CELL_CHARS = 32_767;

/** Columns written as numbers so Excel can sort/filter them; every other column stays text (keeps leading zeros). */
const NUMERIC_COLUMNS = new Set(["StockLevel", "RegularPrice", "SalePrice", "AverageRating"]);

/**
 * The export exactly as SFCC sends it (header + every line, master rows and repeated lines
 * included), split into cells. Lines with fewer cells are padded; extra cells are kept.
 */
export function psvToTable(text: string): { header: string[]; rows: string[][] } {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length === 0) {
    return { header: [], rows: [] };
  }
  const header = lines[0].split("|").map((c) => c.trim());
  const rows = lines.slice(1).map((line) => {
    const cells = line.split("|").map((c) => c.trim());
    while (cells.length < header.length) {
      cells.push("");
    }
    return cells;
  });
  return { header, rows };
}

export function toCellValue(column: string, value: string): string | number {
  if (NUMERIC_COLUMNS.has(column) && value !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) {
      return n;
    }
  }
  return value.length > EXCEL_MAX_CELL_CHARS ? value.slice(0, EXCEL_MAX_CELL_CHARS) : value;
}

/** Writes the whole raw feed to an .xlsx (one sheet, frozen header, autofilter). */
export async function writeCatalogXlsx(text: string, filePath: string, sheetName = "Catálogo"): Promise<number> {
  const { header, rows } = psvToTable(text);
  // Streaming writer: the BR feed has thousands of rows × dozens of columns.
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ filename: filePath, useStyles: true });
  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: "frozen", ySplit: 1 }] });
  const width = Math.max(header.length, ...rows.map((r) => r.length));
  if (header.length > 0) {
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: header.length } };
  }
  sheet.columns = Array.from({ length: width }, (_, i) => ({
    width: Math.min(60, Math.max(10, (header[i] ?? "").length + 2)),
  }));
  const headerRow = sheet.addRow(header);
  headerRow.font = { bold: true };
  headerRow.commit();
  for (const cells of rows) {
    sheet.addRow(cells.map((value, i) => toCellValue(header[i] ?? "", value))).commit();
  }
  sheet.commit();
  await workbook.commit();
  return rows.length;
}
