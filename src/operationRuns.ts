/**
 * Shared by the catalog and the Merchant Center feed routines, which run one SFCC file per
 * operation (vendor-COUNTRY) in sequence.
 */

/**
 * Operations of this run: the env list (comma separated) or every configured one. A local file
 * (CATALOG_FILE / MERCHANT_FEED_FILE) is a single operation's export, so it requires exactly one
 * operation: otherwise the same file would be processed (and published) as every operation.
 */
export function selectOperations({
  list,
  all,
  listVar,
  localFile,
  localFileVar,
}: {
  list: string | undefined;
  all: string[];
  listVar: string;
  localFile: string | undefined;
  localFileVar: string;
}): string[] {
  const operations = (list || all.join(","))
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (localFile && (!list || operations.length !== 1)) {
    throw new Error(
      `${localFileVar} é o arquivo de uma operação só: defina também ${listVar} com uma operação (${all.join(", ")}).`,
    );
  }
  return operations;
}

/**
 * Runs each operation even when an earlier one fails (a missing export or a WebDAV timeout in one
 * site must not keep the others from being published). Returns the operations that failed.
 */
export async function runEachOperation(
  operations: string[],
  run: (operation: string) => Promise<void>,
): Promise<string[]> {
  const failed: string[] = [];
  for (const operation of operations) {
    try {
      await run(operation);
    } catch (error) {
      failed.push(operation);
      console.error(`❌ ${operation}:`, error instanceof Error ? error.message : error);
    }
  }
  return failed;
}

/** Ends the run with an error (non-zero exit) when any operation failed, after all of them ran. */
export function assertNoFailures(failed: string[], total: number): void {
  if (failed.length > 0) {
    throw new Error(`${failed.length} de ${total} operação(ões) falharam: ${failed.join(", ")}`);
  }
}
