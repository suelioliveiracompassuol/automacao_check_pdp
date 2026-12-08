import "../loadEnv.js";
import { assertNoFailures, runEachOperation, selectOperations } from "../operationRuns.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { downloadWebdavFile, type WebdavFile } from "../sfccWebdav.js";
import { analyzeFeed, OPPORTUNITY_SOURCE } from "./analyze.js";
import { measureImages, type ImageSizes } from "./imageSize.js";
import { parseFeedItems } from "./parseFeed.js";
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

/** Feed per operation (vendor-COUNTRY): each site has its own folder under merchantCenter. */
export const MERCHANT_FEED_SOURCES: Record<string, { file: string }> = {
  "natura-BR": { file: "/Impex/merchantCenter/NatBrazil/googleMerchantCenter.xml" },
  "avon-BR": { file: "/Impex/merchantCenter/AvonBrazil/googleMerchantCenter.xml" },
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
  const operations = selectOperations({
    list: process.env.MERCHANT_FEED_OPERATIONS,
    all: Object.keys(MERCHANT_FEED_SOURCES),
    listVar: "MERCHANT_FEED_OPERATIONS",
    localFile: process.env.MERCHANT_FEED_FILE,
    localFileVar: "MERCHANT_FEED_FILE",
  });
  const publish = process.env.MERCHANT_FEED_PUBLISH === "true";
  if (publish && !hasFirestoreCredentials()) {
    throw new Error(
      "MERCHANT_FEED_PUBLISH=true sem FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY: nada seria publicado.",
    );
  }
  fs.mkdirSync(LOCAL_OUTPUT_DIR, { recursive: true });

  const failed = await runEachOperation(operations, async (operation) => {
    console.log(
      process.env.MERCHANT_FEED_FILE
        ? `🛒 Lendo feed do Merchant Center ${operation} de ${process.env.MERCHANT_FEED_FILE}...`
        : `🛒 Baixando feed do Merchant Center ${operation}...`,
    );
    const fetchedAt = new Date().toISOString();
    const download = await loadFeed(operation);
    // Image quality (Google opportunity): only the header of each g:image_link is downloaded.
    // MERCHANT_FEED_IMAGES=false skips it (the rule is then shown as not measured).
    let imageSizes: ImageSizes | undefined;
    if (process.env.MERCHANT_FEED_IMAGES !== "false") {
      const urls = parseFeedItems(download.text).map((item) => item.fields.image_link?.[0] ?? "");
      const started = Date.now();
      imageSizes = await measureImages(urls);
      const failed = [...imageSizes.values()].filter((size) => size === null).length;
      console.log(
        `🖼️  ${imageSizes.size} imagens medidas em ${Math.round((Date.now() - started) / 1000)} s${failed ? ` (${failed} sem medida)` : ""}`,
      );
    }
    const report = analyzeFeed(download.text, {
      operation,
      fetchedAt,
      source: {
        file: download.file,
        lastModified: download.lastModified,
        bytes: Buffer.byteLength(download.text),
      },
    }, imageSizes);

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
    console.log(`🔎 ${errors} erro(s) e ${warnings} alerta(s)`);
    for (const rule of report.rules.filter((r) => r.ids.length > 0 && r.severity !== "opportunity")) {
      console.log(`   ${String(rule.ids.length).padStart(5)}  ${rule.severity === "error" ? "❌" : "⚠️ "} ${rule.label}`);
    }

    console.log(`📈 Oportunidades (${OPPORTUNITY_SOURCE}):`);
    for (const rule of report.rules.filter((r) => r.severity === "opportunity")) {
      if (rule.skipped) {
        console.log(`   ${rule.metric!.padEnd(44)}  não medido`);
        continue;
      }
      const base = rule.evaluated ?? report.totalItems;
      const pct = base > 0 ? (100 * (base - rule.ids.length)) / base : 0;
      console.log(
        `   ${rule.metric!.padEnd(44)} ${pct.toFixed(1).padStart(5)}%  (benchmark ${rule.benchmark}%, ${rule.ids.length} abaixo)`,
      );
    }

    const filePath = path.join(LOCAL_OUTPUT_DIR, `${operation}.json`);
    fs.writeFileSync(filePath, JSON.stringify(report, null, 2), "utf-8");
    console.log(`💾 ${filePath} (${Math.round(reportBytes(report) / 1024)} KB)`);

    if (!publish) {
      console.log("ℹ️  Rodada local: nada publicado no Firestore (use npm run merchant-feed:ci para publicar).");
      return;
    }
    // Only the file name goes out (the WebDAV path is internal).
    const plan = await publishMerchantFeedReport({
      ...report,
      source: { ...report.source, file: path.posix.basename(report.source.file) },
    });
    console.log(
      `☁️  Análise publicada no Firestore (${MERCHANT_FEED_COLLECTION}/${operation}${plan.chunks.length ? `, itens em ${plan.chunks.length} partes` : ""})`,
    );
  });
  assertNoFailures(failed, operations.length);
}

main().catch((error) => {
  console.error("❌", error instanceof Error ? error.message : error);
  process.exit(1);
});
