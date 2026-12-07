import type { MerchantFeedReport } from "./types.js";

export function hasFirestoreCredentials(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY,
  );
}

/**
 * The feed analysis is only for logged-in users: it goes to
 * Firestore (rules: read only when authenticated), never to the static dashboard export.
 * One document per operation.
 */
export const MERCHANT_FEED_COLLECTION = "merchantFeedQuality";

/** Firestore rejects documents above 1 MiB; leave room for field overhead. */
export const MAX_DOC_BYTES = 900_000;

export function reportBytes(report: MerchantFeedReport): number {
  return Buffer.byteLength(JSON.stringify(report));
}

export async function publishMerchantFeedReport(report: MerchantFeedReport): Promise<void> {
  // JSON round trip drops undefined values (Firestore rejects them).
  const json = JSON.stringify(report);
  const size = Buffer.byteLength(json);
  if (size > MAX_DOC_BYTES) {
    throw new Error(
      `Análise do feed ${report.operation} tem ${Math.round(size / 1024)} KB, acima do limite de um documento do Firestore.`,
    );
  }
  // Imported here so a run without credentials never initializes firebase-admin.
  const { db } = await import("../firebase.js");
  await db.collection(MERCHANT_FEED_COLLECTION).doc(report.operation).set(JSON.parse(json));
}
