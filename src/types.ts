import { Page } from "@playwright/test";
import {
  RemoteConfigFlags,
  CommerceFeatureFlags,
} from "./checks/remoteConfig.js";

/**
 * Result of a single feature check
 */
export interface CheckResult {
  feature: string;
  featureKey: string;
  passed: boolean;
  /**
   * Status of the check:
   * - 'pass' = feature present and working
   * - 'fail' = feature expected but not found (bug)
   * - 'disabled' = feature disabled via Remote Config (not a bug)
   * - 'na' = not applicable for this vendor/product
   * - 'warning' = partially verified or optional missing
   * - 'error' = check threw an exception
   */
  status: "pass" | "fail" | "disabled" | "na" | "error" | "warning";
  message: string;
  /** Additional details for debugging */
  details?: Record<string, unknown>;
  /** Remote Config flag key that controls this feature */
  flagKey?: string;
  /** Current value of the Remote Config flag */
  flagValue?: unknown;
  /**
   * Failing checks only (fail/error): true when the SKU's previous run didn't fail this check
   * (or never ran it), the failures most worth a human look; false when it was already failing.
   * See reportHistory.ts.
   */
  newFailure?: boolean;
  /** When an ongoing failure started (as far back as the run history goes). */
  failingSince?: string;
}

/** Screenshot of one step of a check (path relative to the run folder) */
export interface StepScreenshot {
  label: string;
  path: string;
}

/**
 * Result of checking a single PDP
 */
export interface PdpCheckResult {
  sku: string;
  name: string;
  url: string;
  vendor: string;
  country: string;
  /** Channel: ecommerce (default) or socialcommerce (Minha Loja) */
  channel?: Channel;
  /** Platform the check ran on. Defaults to "web" when omitted (legacy reports). */
  platform?: Platform;
  timestamp: string;
  /** Overall status: true if all required checks passed */
  success: boolean;
  /** Page load time in ms */
  loadTime?: number;
  /** Individual feature results */
  features: CheckResult[];
  /** Error if page failed to load */
  error?: string;
  /**
   * The PDP answered HTTP 404/410: the product is no longer on the site (out of the catalog).
   * Reported as a warning, not as a failure: no checks run and `success` stays true.
   */
  unavailable?: string;
  /** Full page screenshot on failure */
  pageScreenshot?: string;
  /** Android: one screenshot per step of the check, in order (saved when the SKU fails) */
  stepScreenshots?: StepScreenshot[];
  /** Playwright trace .zip when PLAYWRIGHT_TRACE is enabled */
  playwrightTracePath?: string;
  /** Captured Remote Config flags for this domain */
  remoteConfigFlags?: RemoteConfigFlags;
  /** Captured Commerce Feature Flags from /feature-flag endpoint */
  commerceFeatureFlags?: CommerceFeatureFlags;
}

export { RemoteConfigFlags, CommerceFeatureFlags };

/**
 * Full monitoring report
 */
/** Where the run's SKU list came from: Firestore, or the config/skus.json fallback. */
export type SkuSource = "firestore" | "json";

export interface MonitoringReport {
  runId: string;
  startTime: string;
  endTime: string;
  durationMs: number;
  /** Absent in runs from before this field existed. */
  skuSource?: SkuSource;
  summary: {
    total: number;
    passed: number;
    failed: number;
    errors: number;
    /** PDPs that answered 404/410 (product unavailable), not counted in passed/failed/errors */
    unavailable?: number;
    /** Failing checks that didn't fail in the SKU's previous run (see reportHistory.ts). */
    newFailures?: number;
  };
  results: PdpCheckResult[];
}

/**
 * Base interface for feature checker functions
 */
export type FeatureChecker = (page: Page) => Promise<CheckResult>;
export type Platform = "web" | "android" | "ios";
export type Vendor = "natura" | "avon";
export type Country = "BR" | "AR" | "CL" | "CO" | "MX" | "PE";
export type Channel = "ecommerce" | "socialcommerce";

export type FeatureKey =
  | "reviews"
  | "aiReviewSummary"
  | "reviewFilter"
  | "reviewSort"
  | "reviewPhotos"
  | "reviewRecommendation"
  | "brandShowcase"
  | "recommendationShowcase"
  | "shopTheSet"
  | "images"
  | "ratingConsistency"
  | "rating"
  | "addToCart"
  | "favoriteButton"
  | "productVariations"
  | "contentBanners"
  | "coupons"
  | "giftModule"
  | "topRatedBadge"
  | "minStockBadge";

export interface SkuConfig {
  sku: string;
  name: string;
  /** URL slug for the product (part between /p/ and /{SKU}) */
  slug?: string;
  vendor: Vendor;
  country: Country;
  /** Channel: ecommerce (default) or socialcommerce (Minha Loja) */
  channel?: Channel;
  /** Optional: specific features expected for this SKU (e.g., perfume should have "gota olfativa") */
  expectedFeatures?: FeatureKey[];
}

export interface DomainConfig {
  vendor: Vendor;
  country: Country;
  /** Channel: ecommerce (default) or socialcommerce */
  channel?: Channel;
  domain: string;
  locale: string;
  /** Query params appended to PDP URLs (e.g., Social Commerce consultoria) */
  queryParams?: string;
  /**
   * Features available on this operation.
   * Only features listed here will be checked. Others are skipped as N/A.
   * This avoids false positives when a feature doesn't exist on an operation.
   */
  availableFeatures: FeatureKey[];
}

export interface FeatureConfig {
  key: FeatureKey;
  name: string;
  /** Some features are vendor-specific */
  supportedVendors?: Vendor[];
  /** Some features are product-category specific */
  optional?: boolean;
}

export type RawSkuConfig = Omit<SkuConfig, "vendor" | "country"> & {
  vendor?: Vendor;
  country?: Country;
};
