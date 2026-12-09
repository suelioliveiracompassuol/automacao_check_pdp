/**
 * Google Merchant Center feed (RSS 2.0 with the g: namespace) exported by SFCC, analyzed for
 * completeness and for what the Merchant Center rejects or limits. The dashboard has its own
 * copy of these types (dashboard/src/lib/types.ts).
 */

/** One <item> of the feed: every g: tag, in order, with all its values (some tags repeat). */
export interface FeedItem {
  fields: Record<string, string[]>;
}

/**
 * How the Merchant Center treats a tag (https://support.google.com/merchants/answer/7052112).
 * "merchantCenter": required by Google but filled in the Merchant Center itself (feed rules),
 * so an empty tag in the file is expected and not a problem (brand, for Natura).
 */
export type FeedFieldRequirement =
  "required" | "merchantCenter" | "dependent" | "optional";

/** Completeness of one tag over the whole feed (the spreadsheet the team used to build by hand). */
export interface FeedFieldStats {
  /** Tag without the namespace, e.g. "brand" (shown as g:brand). */
  tag: string;
  requirement: FeedFieldRequirement;
  /** Items where the tag exists, even empty. */
  present: number;
  /** Items where the tag has a non-empty value. */
  filled: number;
  /** Items where the tag is empty or missing. */
  empty: number;
  /** Distinct non-empty values (1 for a tag that is the same everywhere). */
  distinctValues: number;
  /** Most frequent non-empty value, when it covers most items (e.g. one category for the whole feed). */
  topValue?: { value: string; count: number };
}

export type FeedRuleKey =
  | "missingRequired"
  | "missingGtin"
  | "invalidGtin"
  | "duplicateGtin"
  | "duplicateId"
  | "invalidPrice"
  | "salePriceNotLower"
  | "linkMismatch"
  | "imageLink"
  | "longTitle"
  | "descriptionLength"
  | "titleLength"
  | "imageQuality";

/**
 * error: the Merchant Center rejects or limits the item; warning: worth checking; opportunity: a
 * metric of the "Prioritization list" Google gave the team (e.g. "% items with description
 * length >= 500"). Nothing is rejected: below the benchmark the feed tends to get fewer
 * impressions. Opportunities don't count as errors, warnings or items with a problem.
 */
export type FeedSeverity = "error" | "warning" | "opportunity";

export interface FeedRule {
  key: FeedRuleKey;
  label: string;
  description: string;
  severity: FeedSeverity;
  /** Tags involved, e.g. ["g:price", "g:sale_price"]. */
  fields: string[];
  /** Opportunities: the metric as Google names it in the list. */
  metric?: string;
  /** Opportunities: % of items Google expects to meet it (0-100). */
  benchmark?: number;
}

/**
 * One rule and the items that break it. Grouped by rule (ids only) instead of one object per
 * problem, so the published document stays under Firestore's 1 MiB limit with thousands of
 * items breaking the same rule (GTIN missing in most of the feed).
 */
export interface FeedRuleResult extends FeedRule {
  ids: string[];
  /** Per-item detail when the rule has one (e.g. the invalid GTIN, the two prices). */
  details?: Record<string, string>;
  /**
   * Items the rule could evaluate, when not all of them (image quality: images that couldn't be
   * downloaded). The % is over these. Absent: every item.
   */
  evaluated?: number;
  /** The rule wasn't evaluated in this run (image measuring off), so it has no result. */
  skipped?: boolean;
}

/** What the dashboard shows for each item next to its problems. */
export interface FeedItemSummary {
  title: string;
  inStock: boolean;
  /**
   * Only when the link itself is wrong (linkMismatch). Otherwise the dashboard opens
   * `{storeLink}/p/{any slug}/{id}`: the PDP resolves by the SKU.
   */
  link?: string;
}

export interface MerchantFeedReport {
  /** vendor-COUNTRY, e.g. natura-BR. */
  operation: string;
  fetchedAt: string;
  source: {
    /** Path of the feed on WebDAV (only the file name is published). */
    file: string;
    lastModified?: string;
    bytes: number;
  };
  /** <link> of the feed's channel (the store), e.g. https://www.natura.com.br. */
  storeLink?: string;
  totalItems: number;
  inStock: number;
  /** One entry per tag the feed sends, in the order they first appear. */
  fields: FeedFieldStats[];
  /** Every rule, in order, even the ones nobody breaks. */
  rules: FeedRuleResult[];
  /** Items with at least one problem or opportunity, by g:id. */
  items: Record<string, FeedItemSummary>;
}
