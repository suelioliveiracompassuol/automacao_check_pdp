/** BOM para o Excel reconhecer UTF-8 (acentos). */
const BOM = String.fromCharCode(0xfeff);

/** Baixa um CSV gerado no navegador (export estático: não há servidor para gerar o arquivo). */
export function downloadCsv(content: string, fileName: string): void {
  const blob = new Blob([BOM, content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
