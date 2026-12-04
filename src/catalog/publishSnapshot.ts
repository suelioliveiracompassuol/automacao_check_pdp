import { withoutStock } from "./snapshot.js";
import type { CatalogProduct, CatalogSnapshot } from "./types.js";

/**
 * The published catalog snapshot lives in Firestore, readable only by logged-in users (same
 * rules as `catalogQuality`), instead of being committed: the repository is public and a daily
 * commit would leave an open history of every SKU's prices and availability.
 *
 * Firestore caps a document at 1 MiB and the BR snapshot is ~3 MB, so it is split:
 *   catalogSnapshots/{operation}             → metadata (dates, source, counts)
 *   catalogSnapshots/{operation}/chunks/{i}  → { index, fetchedAt, products: [...] }
 * Everything goes in one batch (atomic), and each chunk carries the run's `fetchedAt` so a
 * reader can tell a half-old/half-new read apart and retry.
 */
export const CATALOG_SNAPSHOT_COLLECTION = "catalogSnapshots";
export const CATALOG_CHUNKS_SUBCOLLECTION = "chunks";

/** Below the 1 MiB document limit, with room for field overhead. */
export const MAX_CHUNK_BYTES = 800_000;

/** A batch request is capped at 10 MiB; keep a margin. */
export const MAX_BATCH_BYTES = 9_000_000;

export interface CatalogSnapshotMeta extends Omit<CatalogSnapshot, "products"> {
  productCount: number;
  chunkCount: number;
}

export interface CatalogSnapshotChunk {
  index: number;
  fetchedAt: string;
  products: CatalogProduct[];
}

/**
 * What goes public (to logged-in users): no stock levels, and only the file name of the
 * export (the WebDAV path is internal).
 */
export function toPublishedSnapshot(snapshot: CatalogSnapshot): CatalogSnapshot {
  const published = withoutStock(snapshot);
  return {
    ...published,
    source: { ...published.source, file: published.source.file.split("/").pop() ?? "" },
  };
}

function jsonBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value));
}

/** Splits the products in order into chunks of at most `maxBytes` of JSON each. */
export function chunkProducts(products: CatalogProduct[], maxBytes = MAX_CHUNK_BYTES): CatalogProduct[][] {
  const chunks: CatalogProduct[][] = [];
  let current: CatalogProduct[] = [];
  let size = 0;
  for (const product of products) {
    const bytes = jsonBytes(product) + 1;
    if (bytes > maxBytes) {
      throw new Error(`Produto ${product.sku} sozinho passa de ${maxBytes} bytes.`);
    }
    if (size + bytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(product);
    size += bytes;
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

export interface SnapshotWritePlan {
  meta: CatalogSnapshotMeta;
  chunks: CatalogSnapshotChunk[];
  /** Chunks of the previous run beyond the new count, to delete in the same batch. */
  staleChunkIndexes: number[];
}

/**
 * Documents to write for a snapshot. Firestore rejects `undefined` values (e.g. a product
 * without image, or source.lastModified), so everything goes through a JSON round trip.
 */
export function planSnapshotWrite(snapshot: CatalogSnapshot, previousChunkCount: number): SnapshotWritePlan {
  const clean = JSON.parse(JSON.stringify(toPublishedSnapshot(snapshot))) as CatalogSnapshot;
  const { products, ...rest } = clean;
  const chunks = chunkProducts(products).map((chunk, index) => ({
    index,
    fetchedAt: clean.fetchedAt,
    products: chunk,
  }));
  const meta: CatalogSnapshotMeta = { ...rest, productCount: products.length, chunkCount: chunks.length };
  const total = jsonBytes(meta) + chunks.reduce((sum, chunk) => sum + jsonBytes(chunk), 0);
  if (total > MAX_BATCH_BYTES) {
    throw new Error(
      `Snapshot do catálogo ${clean.operation} tem ${Math.round(total / 1024)} KB, acima do limite de um batch do Firestore.`,
    );
  }
  const staleChunkIndexes: number[] = [];
  for (let i = chunks.length; i < previousChunkCount; i++) {
    staleChunkIndexes.push(i);
  }
  return { meta, chunks, staleChunkIndexes };
}

/**
 * Rebuilds the snapshot from its documents. Throws when they don't belong to the same run
 * (read while a new one was being written) or some chunk is missing, instead of returning a
 * partial catalog: a partial previous snapshot would make the missing SKUs look new.
 */
export function assembleSnapshot(meta: CatalogSnapshotMeta, chunks: CatalogSnapshotChunk[]): CatalogSnapshot {
  const current = chunks.filter((c) => c.index < meta.chunkCount).sort((a, b) => a.index - b.index);
  if (
    current.length !== meta.chunkCount ||
    current.some((c, i) => c.index !== i || c.fetchedAt !== meta.fetchedAt)
  ) {
    throw new Error(
      `Snapshot do catálogo ${meta.operation} incompleto ou de rodadas diferentes (${current.length}/${meta.chunkCount} partes).`,
    );
  }
  const products = current.flatMap((c) => c.products);
  if (products.length !== meta.productCount) {
    throw new Error(
      `Snapshot do catálogo ${meta.operation} com ${products.length} produtos, esperado ${meta.productCount}.`,
    );
  }
  const { productCount: _count, chunkCount: _chunks, ...rest } = meta;
  void _count;
  void _chunks;
  return { ...rest, products };
}

async function getDb() {
  // Imported here so a run without credentials never initializes firebase-admin.
  const { db } = await import("../firebase.js");
  return db;
}

/** Published snapshot of the operation, or null when none was published yet (first run). */
export async function readPublishedSnapshot(operation: string): Promise<CatalogSnapshot | null> {
  const db = await getDb();
  const ref = db.collection(CATALOG_SNAPSHOT_COLLECTION).doc(operation);
  const metaDoc = await ref.get();
  if (!metaDoc.exists) {
    return null;
  }
  const chunks = await ref.collection(CATALOG_CHUNKS_SUBCOLLECTION).get();
  return assembleSnapshot(
    metaDoc.data() as CatalogSnapshotMeta,
    chunks.docs.map((d) => d.data() as CatalogSnapshotChunk),
  );
}

export async function publishCatalogSnapshot(snapshot: CatalogSnapshot): Promise<SnapshotWritePlan> {
  const db = await getDb();
  const ref = db.collection(CATALOG_SNAPSHOT_COLLECTION).doc(snapshot.operation);
  const previous = await ref.get();
  const previousChunkCount = previous.exists ? Number(previous.get("chunkCount")) || 0 : 0;
  const plan = planSnapshotWrite(snapshot, previousChunkCount);
  const chunksRef = ref.collection(CATALOG_CHUNKS_SUBCOLLECTION);
  const batch = db.batch();
  for (const chunk of plan.chunks) {
    batch.set(chunksRef.doc(String(chunk.index)), chunk);
  }
  for (const index of plan.staleChunkIndexes) {
    batch.delete(chunksRef.doc(String(index)));
  }
  batch.set(ref, plan.meta);
  await batch.commit();
  return plan;
}
