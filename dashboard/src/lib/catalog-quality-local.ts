import fs from 'fs';
import path from 'path';
import type { CatalogQualityReport } from './types';

/**
 * Validação local do catálogo (`npm run catalog` no monitor grava em
 * ../reports/catalog/<operação>.quality.json, pasta ignorada pelo git). Só é lida no
 * `npm run dev`: no build (e no export estático do CI) ela nunca entra, para o conteúdo do
 * catálogo não ir para o HTML público. Fora do dev a página lê só o Firestore, depois do login.
 */
export const LOCAL_CATALOG_DIR = path.join(process.cwd(), '..', 'reports', 'catalog');

export function readLocalCatalogQuality(
  operation: string,
  { dir = LOCAL_CATALOG_DIR, env = process.env.NODE_ENV } = {},
): CatalogQualityReport | null {
  if (env !== 'development') {
    return null;
  }
  const file = path.join(dir, `${operation}.quality.json`);
  if (!fs.existsSync(file)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as CatalogQualityReport;
  } catch (error) {
    console.warn(`Validação local do catálogo ilegível (${file}):`, error);
    return null;
  }
}
