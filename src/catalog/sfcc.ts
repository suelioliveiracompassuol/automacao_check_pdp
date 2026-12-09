/**
 * SFCC catalog export, read over WebDAV (client in ../sfccWebdav.ts).
 */

import { downloadWebdavFile, type WebdavFile } from "../sfccWebdav.js";

/** Export file per operation (vendor-COUNTRY): each site has its own folder under mccfeeds. */
export const CATALOG_SOURCES: Record<string, { file: string }> = {
  "natura-BR": { file: "/Impex/mccfeeds/NatBrazil/catalog_export_retrofit.psv" },
  "avon-BR": { file: "/Impex/mccfeeds/AvonBrazil/catalog_export_retrofit.psv" },
};

export type DownloadedCatalog = WebdavFile;

export async function downloadCatalog(operation: string): Promise<DownloadedCatalog> {
  const source = CATALOG_SOURCES[operation];
  if (!source) {
    throw new Error(
      `Operação sem catálogo configurado: ${operation} (disponíveis: ${Object.keys(CATALOG_SOURCES).join(", ")})`,
    );
  }
  return downloadWebdavFile(source.file);
}
