/** One PDP of the SFCC catalog export (a standalone product, kit or variation). */
export interface CatalogProduct {
  /** Code used in the PDP URL and by the monitor (e.g. NATBRA-44452). */
  sku: string;
  /** Master product for variations (NATBRA-PAI…), otherwise the SKU itself. */
  productId: string;
  name: string;
  slug: string;
  url: string;
  image?: string;
  brand?: string;
  /** CategoryName (e.g. "corpo e banho"). */
  category?: string;
  /** PrimaryCategory: subcategory inside the category (e.g. "hidratante"). */
  primaryCategory?: string;
  /** CategoryID: SFCC id of the category (e.g. "corpo-e-banho"). */
  categoryId?: string;
  productType?: string;
  isVariant: boolean;
  isBundle: boolean;
  /** OnlineAvailability: the PDP can be bought. */
  available: boolean;
  /**
   * StockLevel. Only in the local snapshot (reports/catalog): `withoutStock` drops it from the
   * published one (docs/catalog goes to the repo and to the public dashboard).
   */
  stock?: number | null;
  regularPrice: number | null;
  salePrice: number | null;
  rating: number | null;
  /**
   * When the SKU first showed up in a download. The export has no launch date, so new
   * products are the ones that appear after the first download (`baselineAt`).
   */
  firstSeenAt: string;
}

export interface CatalogSnapshot {
  /** vendor-COUNTRY, e.g. natura-BR. */
  operation: string;
  fetchedAt: string;
  /** First download of this operation: SKUs seen then are the existing catalog, not launches. */
  baselineAt: string;
  source: {
    file: string;
    /** Last-Modified of the export on WebDAV (the feed is regenerated during the day). */
    lastModified?: string;
    /** Rows in the file, master rows included. */
    rows: number;
  };
  products: CatalogProduct[];
}

/** Rules of the catalog-only validation (`quality.ts`); the dashboard reads them from the report. */
export type CatalogRuleKey =
  | "typeConcentration"
  | "nameType"
  | "nameVolume"
  | "priceDiscount"
  | "missingPrice"
  | "missingImage"
  | "missingDescription"
  | "noteTypo"
  | "pdpLink";

export type CatalogIssueSeverity = "error" | "warning";

export interface CatalogRule {
  key: CatalogRuleKey;
  label: string;
  description: string;
}

/** One problem found in one SKU's row of the export. */
export interface CatalogIssue {
  sku: string;
  name: string;
  url: string;
  available: boolean;
  rule: CatalogRuleKey;
  severity: CatalogIssueSeverity;
  /** Columns of the export involved, e.g. ["Type of Product", "Concentration"]. */
  fields: string[];
  message: string;
}

export interface CatalogQualityReport {
  operation: string;
  fetchedAt: string;
  source: CatalogSnapshot["source"];
  /** PDPs checked (one per SKU, master rows excluded). */
  checked: number;
  rules: CatalogRule[];
  issues: CatalogIssue[];
  /** Which product columns answer the customer-profile questions (`profileCoverage.ts`). */
  profileCoverage?: CatalogProfileCoverage;
}

/** One suggested export column for a profile question, over the question's PDPs. */
export interface ProfileFieldCoverage {
  column: string;
  filled: number;
  empty: number;
  /** Each value as the export writes it, with how many PDPs have it (most common first). */
  values: { value: string; count: number }[];
}

export interface ProfileQuestionCoverage {
  key: string;
  /** Block of the profile form: Cabelos, Maquiagem or Rosto. */
  block: string;
  /** Name of the card's tag, e.g. "tipo de cabelo". */
  label: string;
  /** The question as the customer reads it (pt-BR). */
  question: string;
  answers: string[];
  /** Which PDPs the question applies to, e.g. "cabelos". */
  universeLabel: string;
  /** Available PDPs of that category. */
  universe: number;
  fields: ProfileFieldCoverage[];
}

export interface CatalogProfileCoverage {
  questions: ProfileQuestionCoverage[];
}
