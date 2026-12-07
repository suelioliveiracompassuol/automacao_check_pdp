import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase-client';
import type { MerchantFeedReport } from './types';

/**
 * Análise do feed do Google Merchant Center, publicada pelo `npm run merchant-feed:ci` no
 * Firestore. Como a validação do catálogo, não vai no export estático: só é lida no navegador,
 * depois do login, e as regras do Firestore recusam a leitura de quem não está autenticado.
 */
const COL = 'merchantFeedQuality';

/** null quando a operação ainda não tem análise publicada. */
export async function readMerchantFeedReport(
  operation: string,
): Promise<MerchantFeedReport | null> {
  const snap = await getDoc(doc(db, COL, operation));
  return snap.exists() ? (snap.data() as MerchantFeedReport) : null;
}
