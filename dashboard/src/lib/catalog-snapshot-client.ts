import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from './firebase-client';
import type { CatalogProduct, CatalogSnapshot } from './types';

/**
 * Lista de produtos do catálogo, publicada pelo `npm run catalog:ci` no Firestore. Não vai no
 * export estático nem no repositório (que é público): só é lida no navegador, depois do login,
 * e as regras do Firestore recusam a leitura de quem não está autenticado.
 *
 * O snapshot passa de 1 MB (limite de um documento), então vem dividido:
 *   catalogSnapshots/{operação}             → metadados
 *   catalogSnapshots/{operação}/chunks/{i}  → { index, fetchedAt, products }
 * Mesmo formato de `src/catalog/publishSnapshot.ts` no monitor.
 */
const COL = 'catalogSnapshots';
const CHUNKS = 'chunks';

export interface CatalogSnapshotMeta extends Omit<CatalogSnapshot, 'products'> {
  productCount: number;
  chunkCount: number;
}

export interface CatalogSnapshotChunk {
  index: number;
  fetchedAt: string;
  products: CatalogProduct[];
}

export class InconsistentSnapshotError extends Error {}

/**
 * Junta as partes. Falha se faltar parte ou se elas forem de rodadas diferentes (leitura no
 * meio de uma publicação), em vez de mostrar um catálogo pela metade.
 */
export function assembleCatalogSnapshot(
  meta: CatalogSnapshotMeta,
  chunks: CatalogSnapshotChunk[],
): CatalogSnapshot {
  const current = chunks.filter((c) => c.index < meta.chunkCount).sort((a, b) => a.index - b.index);
  if (
    current.length !== meta.chunkCount ||
    current.some((c, i) => c.index !== i || c.fetchedAt !== meta.fetchedAt)
  ) {
    throw new InconsistentSnapshotError(
      `Catálogo ${meta.operation} incompleto ou de rodadas diferentes (${current.length}/${meta.chunkCount} partes).`,
    );
  }
  const products = current.flatMap((c) => c.products);
  if (products.length !== meta.productCount) {
    throw new InconsistentSnapshotError(
      `Catálogo ${meta.operation} com ${products.length} produtos, esperado ${meta.productCount}.`,
    );
  }
  return {
    operation: meta.operation,
    fetchedAt: meta.fetchedAt,
    baselineAt: meta.baselineAt,
    source: meta.source,
    products,
  };
}

async function readOnce(operation: string): Promise<CatalogSnapshot | null> {
  const metaSnap = await getDoc(doc(db, COL, operation));
  if (!metaSnap.exists()) {
    return null;
  }
  const chunks = await getDocs(collection(db, COL, operation, CHUNKS));
  return assembleCatalogSnapshot(
    metaSnap.data() as CatalogSnapshotMeta,
    chunks.docs.map((d) => d.data() as CatalogSnapshotChunk),
  );
}

/** null quando a operação ainda não tem catálogo publicado. Tenta de novo uma vez se pegar a publicação no meio. */
export async function readCatalogSnapshot(operation: string): Promise<CatalogSnapshot | null> {
  try {
    return await readOnce(operation);
  } catch (error) {
    if (error instanceof InconsistentSnapshotError) {
      return readOnce(operation);
    }
    throw error;
  }
}
