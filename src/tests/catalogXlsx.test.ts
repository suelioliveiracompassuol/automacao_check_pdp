/**
 * Unit tests for the Excel copy of the SFCC catalog export — no browser, no network.
 */

import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import ExcelJS from "exceljs";
import { EXCEL_MAX_CELL_CHARS, psvToTable, toCellValue, writeCatalogXlsx } from "../catalog/xlsx.js";

const PSV = [
  "SkuID|ProductID|IsMaster|ProductName|StockLevel|RegularPrice|ProductCode",
  "NATBRA-PAI1|NATBRA-PAI1|Y|Batom (pai)|||",
  "NATBRA-1|NATBRA-PAI1|N|Batom Vermelho|10|49.9|00123",
  "NATBRA-1|NATBRA-PAI1|N|Batom Vermelho|10|49.9|00123",
  "NATBRA-2|NATBRA-2|N|Curto",
  "",
].join("\r\n");

test.describe("Catálogo em Excel", () => {
  test("mantém o arquivo inteiro: linhas pai, repetidas e curtas", () => {
    const { header, rows } = psvToTable(PSV);
    expect(header).toHaveLength(7);
    expect(rows).toHaveLength(4);
    expect(rows[3]).toEqual(["NATBRA-2", "NATBRA-2", "N", "Curto", "", "", ""]);
  });

  test("só as colunas numéricas viram número; o resto continua texto", () => {
    expect(toCellValue("StockLevel", "10")).toBe(10);
    expect(toCellValue("RegularPrice", "49.9")).toBe(49.9);
    expect(toCellValue("RegularPrice", "")).toBe("");
    expect(toCellValue("ProductCode", "00123")).toBe("00123");
    expect(toCellValue("Description", "x".repeat(40_000))).toHaveLength(EXCEL_MAX_CELL_CHARS);
  });

  test("grava um .xlsx que o Excel consegue abrir", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "catalog-xlsx-"));
    const file = path.join(dir, "natura-BR.xlsx");
    try {
      expect(await writeCatalogXlsx(PSV, file, "natura-BR")).toBe(4);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(file);
      const sheet = workbook.getWorksheet("natura-BR");
      expect(sheet?.rowCount).toBe(5);
      expect(sheet?.getRow(1).getCell(1).value).toBe("SkuID");
      expect(sheet?.getRow(3).getCell(5).value).toBe(10);
      expect(sheet?.getRow(3).getCell(7).value).toBe("00123");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
