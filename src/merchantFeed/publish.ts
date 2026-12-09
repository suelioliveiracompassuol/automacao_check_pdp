import type { FeedItemSummary, MerchantFeedReport } from "./types.js";

export function hasFirestoreCredentials(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY,
  );
}

/**
 * The feed analysis is only for logged-in users: it goes to Firestore (rules: read only when
 * authenticated), never to the static dashboard export. One document per operation:
 *   merchantFeedQuality/{operation}             → the whole report, when it fits in a document
 *   merchantFeedQuality/{operation}/chunks/{i}  → { index, fetchedAt, items }, only when it
 *                                                 doesn't (a feed with many more items with problems)
 * When split, the main document keeps everything but the items (`items: {}`), plus
 * `itemChunks`/`itemCount`. Everything goes in one batch, and each chunk carries the run's
 * `fetchedAt`, like the catalog snapshot (../catalog/publishSnapshot.ts).
 */
export const MERCHANT_FEED_COLLECTION = "merchantFeedQuality";
export const MERCHANT_FEED_CHUNKS_SUBCOLLECTION = "chunks";

/** Firestore rejects documents above 1 MiB; leave room for field overhead. */
export const MAX_DOC_BYTES = 900_000;

/** Each items chunk, below the document limit. */
export const MAX_CHUNK_BYTES = 800_000;

/** A batch request is capped at 10 MiB; keep a margin. */
export const MAX_BATCH_BYTES = 9_000_000;

/** Main document: the report, with the items moved to chunks when it is split. */
export interface PublishedMerchantFeedReport extends MerchantFeedReport {
  /** Number of items chunks (absent: the items are in this document). */
  itemChunks?: number;
  /** Number of items across the chunks, to check a read is complete. */
  itemCount?: number;
}

export interface MerchantFeedItemsChunk {
  index: number;
  fetchedAt: string;
  items: Record<string, FeedItemSummary>;
}

export interface MerchantFeedWritePlan {
  report: PublishedMerchantFeedReport;
  chunks: MerchantFeedItemsChunk[];
  /** Chunks of the previous run beyond the new count, to delete in the same batch. */
  staleChunkIndexes: number[];
}

function jsonBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value));
}

export function reportBytes(report: MerchantFeedReport): number {
  return jsonBytes(report);
}

/** Splits the items, in order, into chunks of at most `maxBytes` of JSON each. */
export function chunkItems(
  items: Record<string, FeedItemSummary>,
  maxBytes = MAX_CHUNK_BYTES,
): Record<string, FeedItemSummary>[] {
  const chunks: Record<string, FeedItemSummary>[] = [];
  let current: Record<string, FeedItemSummary> = {};
  let size = 0;
  for (const [id, item] of Object.entries(items)) {
    const bytes = jsonBytes({ [id]: item });
    if (size + bytes > maxBytes && size > 0) {
      chunks.push(current);
      current = {};
      size = 0;
    }
    current[id] = item;
    size += bytes;
  }
  if (size > 0) {
    chunks.push(current);
  }
  return chunks;
}

/**
 * Documents to write. A report that fits stays one document, as before; a bigger one moves its
 * items to chunks. Firestore rejects `undefined` values, so everything goes through a JSON
 * round trip.
 */
export function planMerchantFeedWrite(
  report: MerchantFeedReport,
  previousChunkCount: number,
): MerchantFeedWritePlan {
  const clean = JSON.parse(JSON.stringify(report)) as MerchantFeedReport;
  const staleFrom = (count: number) =>
    Array.from({ length: Math.max(0, previousChunkCount - count) }, (_, i) => count + i);
  if (jsonBytes(clean) <= MAX_DOC_BYTES) {
    return { report: clean, chunks: [], staleChunkIndexes: staleFrom(0) };
  }
  const chunks = chunkItems(clean.items).map((items, index) => ({
    index,
    fetchedAt: clean.fetchedAt,
    items,
  }));
  const main: PublishedMerchantFeedReport = {
    ...clean,
    items: {},
    itemChunks: chunks.length,
    itemCount: Object.keys(clean.items).length,
  };
  const mainBytes = jsonBytes(main);
  if (mainBytes > MAX_DOC_BYTES) {
    throw new Error(
      `Análise do feed ${clean.operation} tem ${Math.round(mainBytes / 1024)} KB sem os itens, acima do limite de um documento do Firestore.`,
    );
  }
  const total = mainBytes + chunks.reduce((sum, chunk) => sum + jsonBytes(chunk), 0);
  if (total > MAX_BATCH_BYTES) {
    throw new Error(
      `Análise do feed ${clean.operation} tem ${Math.round(total / 1024)} KB, acima do limite de um batch do Firestore.`,
    );
  }
  return { report: main, chunks, staleChunkIndexes: staleFrom(chunks.length) };
}

export async function publishMerchantFeedReport(report: MerchantFeedReport): Promise<MerchantFeedWritePlan> {
  // Imported here so a run without credentials never initializes firebase-admin.
  const { db } = await import("../firebase.js");
  const ref = db.collection(MERCHANT_FEED_COLLECTION).doc(report.operation);
  const previous = await ref.get();
  const previousChunkCount = previous.exists ? Number(previous.get("itemChunks")) || 0 : 0;
  const plan = planMerchantFeedWrite(report, previousChunkCount);
  const chunksRef = ref.collection(MERCHANT_FEED_CHUNKS_SUBCOLLECTION);
  const batch = db.batch();
  for (const chunk of plan.chunks) {
    batch.set(chunksRef.doc(String(chunk.index)), chunk);
  }
  for (const index of plan.staleChunkIndexes) {
    batch.delete(chunksRef.doc(String(index)));
  }
  batch.set(ref, plan.report);
  await batch.commit();
  return plan;
}
