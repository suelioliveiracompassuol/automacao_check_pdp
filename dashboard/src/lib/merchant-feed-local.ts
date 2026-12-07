import fs from 'fs';
import path from 'path';
import type { MerchantFeedReport } from './types';

/**
 * Análise local do feed (`npm run merchant-feed` no monitor grava em ../reports/merchant-feed,
 * pasta ignorada pelo git). Só é lida no `npm run dev`: no build (e no export estático do CI)
 * ela nunca entra, para o conteúdo do feed não ir para o HTML público. Fora do dev a página lê
 * só o Firestore, depois do login.
 */
export const LOCAL_MERCHANT_FEED_DIR = path.join(process.cwd(), '..', 'reports', 'merchant-feed');

export function readLocalMerchantFeedReport(
  operation: string,
  { dir = LOCAL_MERCHANT_FEED_DIR, env = process.env.NODE_ENV } = {},
): MerchantFeedReport | null {
  if (env !== 'development') {
    return null;
  }
  const file = path.join(dir, `${operation}.json`);
  if (!fs.existsSync(file)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as MerchantFeedReport;
  } catch (error) {
    console.warn(`Análise local do feed ilegível (${file}):`, error);
    return null;
  }
}
