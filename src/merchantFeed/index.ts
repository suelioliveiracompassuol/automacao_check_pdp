import "../loadEnv.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { downloadWebdavFile, type WebdavFile } from "../sfccWebdav.js";
import { analyzeFeed } from "./analyze.js";
import {
  hasFirestoreCredentials,
  MERCHANT_FEED_COLLECTION,
  publishMerchantFeedReport,
  reportBytes,
} from "./publish.js";

/**
 * Google Merchant Center feed exported by SFCC, analyzed for completeness and for what the
 * Merchant Center rejects. `npm run merchant-feed` keeps everything local (git-ignored
 * reports/merchant-feed/); `npm run merchant-feed:ci` (MERCHANT_FEED_PUBLISH=true, the
 * Google Merchant Feed workflow) also publishes the analysis to Firestore for the dashboard.
 */

/** Feed per operation. Only Natura BR for now. */
export const MERCHANT_FEED_SOURCES: Record<string, { file: string }> = {
  "natura-BR": { file: "/Impex/merchantCenter/NatBrazil/googleMerchantCenter.xml" },
};

const LOCAL_OUTPUT_DIR = path.resolve(process.cwd(), "reports/merchant-feed");

/** MERCHANT_FEED_FILE reads a local copy of the XML instead of downloading (one operation only). */
async function loadFeed(operation: string): Promise<WebdavFile> {
  const source = MERCHANT_FEED_SOURCES[operation];
  if (!source) {
    throw new Error(
      `Operação sem feed configurado: ${operation} (disponíveis: ${Object.keys(MERCHANT_FEED_SOURCES).join(", ")})`,
    );
  }
  const localFile = process.env.MERCHANT_FEED_FILE;
  if (!localFile) {
    return downloadWebdavFile(source.file);
  }
  return {
    file: source.file,
    text: fs.readFileSync(localFile, "utf-8"),
    lastModified: fs.statSync(localFile).mtime.toISOString(),
  };
}

async function main(): Promise<void> {
  const operations = (process.env.MERCHANT_FEED_OPERATIONS || "natura-BR")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const publish = process.env.MERCHANT_FEED_PUBLISH === "true";
  if (publish && !hasFirestoreCredentials()) {
    throw new Error(
      "MERCHANT_FEED_PUBLISH=true sem FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY: nada seria publicado.",
    );
  }
  fs.mkdirSync(LOCAL_OUTPUT_DIR, { recursive: true });

  for (const operation of operations) {
    console.log(
      process.env.MERCHANT_FEED_FILE
        ? `🛒 Lendo feed do Merchant Center ${operation} de ${process.env.MERCHANT_FEED_FILE}...`
        : `🛒 Baixando feed do Merchant Center ${operation}...`,
    );
    const fetchedAt = new Date().toISOString();
    const download = await loadFeed(operation);
    const report = analyzeFeed(download.text, {
      operation,
      fetchedAt,
      source: {
        file: download.file,
        lastModified: download.lastModified,
        bytes: Buffer.byteLength(download.text),
      },
    });

    console.log(`   ${report.totalItems} itens (${report.inStock} em estoque)`);
    console.log("   Preenchimento por campo:");
    for (const f of report.fields) {
      const pct = report.totalItems > 0 ? (100 * f.filled) / report.totalItems : 0;
      console.log(
        `   ${`g:${f.tag}`.padEnd(26)} ${String(f.filled).padStart(6)} / ${report.totalItems}  ${pct.toFixed(1).padStart(5)}%  (${f.requirement})`,
      );
    }
    const errors = report.rules.filter((r) => r.severity === "error").reduce((n, r) => n + r.ids.length, 0);
    const warnings = report.rules.filter((r) => r.severity === "warning").reduce((n, r) => n + r.ids.length, 0);
    console.log(`🔎 ${errors} erro(s) e ${warnings} alerta(s) em ${Object.keys(report.items).length} itens`);
    for (const rule of report.rules.filter((r) => r.ids.length > 0)) {
      console.log(`   ${String(rule.ids.length).padStart(5)}  ${rule.severity === "error" ? "❌" : "⚠️ "} ${rule.label}`);
    }

    const filePath = path.join(LOCAL_OUTPUT_DIR, `${operation}.json`);
    fs.writeFileSync(filePath, JSON.stringify(report, null, 2), "utf-8");
    console.log(`💾 ${filePath} (${Math.round(reportBytes(report) / 1024)} KB)`);

    if (!publish) {
      console.log("ℹ️  Rodada local: nada publicado no Firestore (use npm run merchant-feed:ci para publicar).");
      continue;
    }
    // Only the file name goes out (the WebDAV path is internal).
    await publishMerchantFeedReport({
      ...report,
      source: { ...report.source, file: path.posix.basename(report.source.file) },
    });
    console.log(`☁️  Análise publicada no Firestore (${MERCHANT_FEED_COLLECTION}/${operation})`);
  }
}

main().catch((error) => {
  console.error("❌", error instanceof Error ? error.message : error);
  process.exit(1);
});
