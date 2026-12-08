import "../loadEnv.js";
import { assertNoFailures, runEachOperation, selectOperations } from "../operationRuns.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { parseCatalogRows, toProduct } from "./parseCatalog.js";
import { CATALOG_QUALITY_COLLECTION, hasFirestoreCredentials, publishCatalogQuality } from "./publish.js";
import {
  CATALOG_SNAPSHOT_COLLECTION,
  publishCatalogSnapshot,
  readPublishedSnapshot,
} from "./publishSnapshot.js";
import { buildProfileCoverage } from "./profileCoverage.js";
import { checkCatalogQuality } from "./quality.js";
import { CATALOG_SOURCES, downloadCatalog, type DownloadedCatalog } from "./sfcc.js";
import { buildSnapshot, newProducts } from "./snapshot.js";
import type { CatalogSnapshot } from "./types.js";
import { writeCatalogXlsx } from "./xlsx.js";

/**
 * Local files (git-ignored): full snapshot with stock, the whole feed in Excel and the
 * validation. Nothing of the catalog is committed (the repository is public).
 */
const LOCAL_OUTPUT_DIR = path.resolve(process.cwd(), "reports/catalog");

/**
 * CATALOG_PUBLISH=true (`npm run catalog:ci`, the workflow): the previous snapshot comes from
 * Firestore and the new one, plus the validation, is published there (logged-in users only).
 * Otherwise (`npm run catalog`) the run is local only: previous snapshot from reports/catalog,
 * nothing published, so a local test never moves the published baseline.
 */
function isPublishRun(): boolean {
  return process.env.CATALOG_PUBLISH === "true";
}

function readPrevious(filePath: string): CatalogSnapshot | null {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as CatalogSnapshot;
  } catch (e) {
    console.warn(`⚠️  Snapshot anterior ilegível (${filePath}); começando uma nova base:`, e);
    return null;
  }
}

/** CATALOG_FILE reads a local export instead of downloading (one operation only). */
async function loadCatalog(operation: string): Promise<DownloadedCatalog> {
  const localFile = process.env.CATALOG_FILE;
  if (!localFile) {
    return downloadCatalog(operation);
  }
  return {
    file: CATALOG_SOURCES[operation]?.file ?? path.basename(localFile),
    text: fs.readFileSync(localFile, "utf-8"),
    lastModified: fs.statSync(localFile).mtime.toISOString(),
  };
}

async function main(): Promise<void> {
  const operations = selectOperations({
    list: process.env.CATALOG_OPERATIONS,
    all: Object.keys(CATALOG_SOURCES),
    listVar: "CATALOG_OPERATIONS",
    localFile: process.env.CATALOG_FILE,
    localFileVar: "CATALOG_FILE",
  });
  const publish = isPublishRun();
  if (publish && !hasFirestoreCredentials()) {
    throw new Error(
      "CATALOG_PUBLISH=true sem FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY: nada seria publicado.",
    );
  }
  fs.mkdirSync(LOCAL_OUTPUT_DIR, { recursive: true });

  const failed = await runEachOperation(operations, async (operation) => {
    console.log(
      process.env.CATALOG_FILE
        ? `📦 Lendo catálogo ${operation} de ${process.env.CATALOG_FILE}...`
        : `📦 Baixando catálogo ${operation}...`,
    );
    const fetchedAt = new Date().toISOString();
    const download = await loadCatalog(operation);
    const rows = download.text.split(/\r?\n/).filter((l) => l.trim() !== "").length - 1;
    const catalogRows = parseCatalogRows(download.text);
    const products = catalogRows.map(toProduct);
    const source = { file: download.file, lastModified: download.lastModified, rows };

    const filePath = path.join(LOCAL_OUTPUT_DIR, `${operation}.json`);
    // A read error throws (the run fails) instead of becoming "no previous snapshot": that
    // would turn this run into a new baseline and erase which products are new.
    const previous = publish ? await readPublishedSnapshot(operation) : readPrevious(filePath);
    const snapshot = buildSnapshot({
      operation,
      fetchedAt,
      products,
      previous,
      source,
    });
    fs.writeFileSync(filePath, JSON.stringify(snapshot, null, 2), "utf-8");

    const fresh = newProducts(snapshot);
    console.log(
      `   ${rows} linhas no arquivo (o feed repete linhas e inclui os produtos pai) → ${snapshot.products.length} PDPs (${snapshot.products.filter((p) => p.available).length} disponíveis)`,
    );
    console.log(
      previous
        ? `   ${fresh.length} produto(s) novo(s) desde ${snapshot.baselineAt}`
        : "   Primeiro download: esta é a base; os próximos downloads apontam o que entrou depois.",
    );
    for (const p of fresh.slice(0, 20)) {
      console.log(`   🆕 ${p.sku} ${p.name}`);
    }
    console.log(`💾 ${filePath}`);

    // The whole feed (every column and line, as SFCC sends it) for reading in Excel.
    const xlsxPath = path.join(LOCAL_OUTPUT_DIR, `${operation}.xlsx`);
    try {
      const written = await writeCatalogXlsx(download.text, xlsxPath, operation);
      console.log(`📊 ${xlsxPath} (${written} linhas, feed completo)`);
    } catch (e) {
      // Usually the file is open in Excel (locked on Windows); the rest of the run still matters.
      console.warn(`⚠️  Não foi possível gravar ${xlsxPath}:`, e instanceof Error ? e.message : e);
    }

    const quality = {
      ...checkCatalogQuality(catalogRows, { operation, fetchedAt, source }),
      // Same document as the validation, so it needs no Firestore rule of its own.
      profileCoverage: buildProfileCoverage(catalogRows),
    };
    const qualityPath = path.join(LOCAL_OUTPUT_DIR, `${operation}.quality.json`);
    fs.writeFileSync(qualityPath, JSON.stringify(quality, null, 2), "utf-8");
    const errors = quality.issues.filter((i) => i.severity === "error").length;
    console.log(
      `🔎 Validação do catálogo: ${errors} erro(s), ${quality.issues.length - errors} alerta(s) em ${quality.checked} PDPs`,
    );
    for (const rule of quality.rules) {
      const count = quality.issues.filter((i) => i.rule === rule.key).length;
      if (count > 0) {
        console.log(`   ${String(count).padStart(5)}  ${rule.label}`);
      }
    }
    for (const q of quality.profileCoverage.questions) {
      const fields = q.fields.map((f) => `${f.column} ${f.filled} preenchido(s)/${f.empty} vazio(s)`);
      console.log(`   👤 ${q.block} · ${q.label} (${q.universe} PDPs): ${fields.join(" · ")}`);
    }
    console.log(`💾 ${qualityPath}`);

    if (!publish) {
      console.log("ℹ️  Rodada local: nada publicado no Firestore (use npm run catalog:ci para publicar).");
      return;
    }
    const plan = await publishCatalogSnapshot(snapshot);
    console.log(
      `☁️  Snapshot publicado no Firestore (${CATALOG_SNAPSHOT_COLLECTION}/${operation}, ${plan.meta.productCount} PDPs em ${plan.chunks.length} parte(s), sem estoque)`,
    );
    // Only the file name of the export goes out, like the snapshot (the WebDAV path is internal).
    await publishCatalogQuality({ ...quality, source: { ...source, file: path.posix.basename(source.file) } });
    console.log(`☁️  Validação publicada no Firestore (${CATALOG_QUALITY_COLLECTION}/${operation})`);
  });
  assertNoFailures(failed, operations.length);
}

main().catch((error) => {
  console.error("❌", error instanceof Error ? error.message : error);
  process.exit(1);
});
