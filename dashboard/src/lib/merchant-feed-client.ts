import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from './firebase-client';
import type { FeedItemSummary, MerchantFeedReport } from './types';

/**
 * Análise do feed do Google Merchant Center, publicada pelo `npm run merchant-feed:ci` no
 * Firestore. Como a validação do catálogo, não vai no export estático: só é lida no navegador,
 * depois do login, e as regras do Firestore recusam a leitura de quem não está autenticado.
 *
 * Um documento por operação. Quando a análise passa do limite de um documento (muitos itens
 * com problema), os itens vão em partes:
 *   merchantFeedQuality/{operação}             → a análise, com `items: {}` e `itemChunks`
 *   merchantFeedQuality/{operação}/chunks/{i}  → { index, fetchedAt, items }
 * Mesmo formato de `src/merchantFeed/publish.ts` no monitor.
 */
const COL = 'merchantFeedQuality';
const CHUNKS = 'chunks';

export interface PublishedMerchantFeedReport extends MerchantFeedReport {
  itemChunks?: number;
  itemCount?: number;
}

export interface MerchantFeedItemsChunk {
  index: number;
  fetchedAt: string;
  items: Record<string, FeedItemSummary>;
}

export class InconsistentMerchantFeedError extends Error {}

/**
 * Junta os itens das partes. Falha se faltar parte ou se elas forem de rodadas diferentes
 * (leitura no meio de uma publicação), em vez de mostrar a lista pela metade.
 */
export function assembleMerchantFeedReport(
  published: PublishedMerchantFeedReport,
  chunks: MerchantFeedItemsChunk[],
): MerchantFeedReport {
  const { itemChunks, itemCount, ...report } = published;
  if (!itemChunks) {
    return report;
  }
  const current = chunks.filter((c) => c.index < itemChunks).sort((a, b) => a.index - b.index);
  if (
    current.length !== itemChunks ||
    current.some((c, i) => c.index !== i || c.fetchedAt !== report.fetchedAt)
  ) {
    throw new InconsistentMerchantFeedError(
      `Análise do feed ${report.operation} incompleta ou de rodadas diferentes (${current.length}/${itemChunks} partes).`,
    );
  }
  const items = Object.assign({}, ...current.map((c) => c.items)) as Record<
    string,
    FeedItemSummary
  >;
  if (Object.keys(items).length !== itemCount) {
    throw new InconsistentMerchantFeedError(
      `Análise do feed ${report.operation} com ${Object.keys(items).length} itens, esperado ${itemCount}.`,
    );
  }
  return { ...report, items };
}

async function readOnce(operation: string): Promise<MerchantFeedReport | null> {
  const snap = await getDoc(doc(db, COL, operation));
  if (!snap.exists()) {
    return null;
  }
  const published = snap.data() as PublishedMerchantFeedReport;
  if (!published.itemChunks) {
    return assembleMerchantFeedReport(published, []);
  }
  const chunks = await getDocs(collection(db, COL, operation, CHUNKS));
  return assembleMerchantFeedReport(
    published,
    chunks.docs.map((d) => d.data() as MerchantFeedItemsChunk),
  );
}

/**
 * Só o documento principal (totais, campos e regras), sem as partes dos itens: o bastante para
 * os resumos da matriz de /catalogo. `items` pode vir vazio (análise em partes).
 */
export async function readMerchantFeedSummary(
  operation: string,
): Promise<MerchantFeedReport | null> {
  const snap = await getDoc(doc(db, COL, operation));
  if (!snap.exists()) {
    return null;
  }
  const {
    itemChunks: _chunks,
    itemCount: _count,
    ...report
  } = snap.data() as PublishedMerchantFeedReport;
  void _chunks;
  void _count;
  return report;
}

/** null quando a operação ainda não tem análise publicada. Tenta de novo uma vez se pegar a publicação no meio. */
export async function readMerchantFeedReport(
  operation: string,
): Promise<MerchantFeedReport | null> {
  try {
    return await readOnce(operation);
  } catch (error) {
    if (error instanceof InconsistentMerchantFeedError) {
      return readOnce(operation);
    }
    throw error;
  }
}
