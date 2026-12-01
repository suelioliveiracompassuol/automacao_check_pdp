import { Page } from "@playwright/test";
import { CheckResult } from "../types.js";
import {
  getReviewCount,
  getGoToReviewsButtonReviewCount,
  pollUntilVisible,
} from "../utils.js";
import { TIMING } from "./configs/config.js";

const REVIEWS_CONTAINER_SELECTOR = '[data-testid="reviews-component"], #reviews';
const REVIEWS_FILTER_ICON_SELECTOR =
  '#reviews [data-testid="reviews-filter"], #reviews i[class*="natds-icons-outlined-action-filter"]';

/**
 * #reviews may fail to become "visible" within the wait timeout even when the
 * product genuinely has reviews (e.g. long review lists take longer to
 * hydrate). The go-to-reviews-button lives outside #reviews and always
 * reflects the real review count, so we use it to tell a true zero-review
 * product apart from a container that simply didn't render in time —
 * the latter is a real failure, not a "not applicable" warning.
 */
async function resolveMissingReviewsContainer(
  page: Page,
  feature: string,
  featureKey: string,
  notApplicableMessage: string,
): Promise<CheckResult> {
  const btnReviewCount = await getGoToReviewsButtonReviewCount(page);

  if (btnReviewCount === null) {
    return {
      feature,
      featureKey,
      passed: false,
      status: "fail",
      message: "Container #reviews não encontrado",
    };
  }

  if (btnReviewCount === 0) {
    return {
      feature,
      featureKey,
      passed: true,
      status: "warning",
      message: notApplicableMessage,
    };
  }

  return {
    feature,
    featureKey,
    passed: false,
    status: "fail",
    message: `Container #reviews não carregou a tempo (produto tem ${btnReviewCount} avaliação(ões))`,
  };
}

/**
 * Check if reviews filter button is present in the reviews section.
 *
 * Structural detection:
 * - Looks for the filter icon (natds-icons-outlined-action-filter) inside #reviews
 * - The filter button enables filtering reviews by media (photos/videos)
 */
export async function checkReviewFilter(page: Page): Promise<CheckResult> {
  const featureKey = "reviewFilter";
  const feature = "Filtro de avaliações";

  try {
    const hasReviews = await pollUntilVisible(page, REVIEWS_CONTAINER_SELECTOR, 20000);

    if (!hasReviews) {
      return resolveMissingReviewsContainer(
        page,
        feature,
        featureKey,
        "Produto sem avaliações — filtro não se aplica",
      );
    }

    // If product has no reviews, filter/sort/photos won't appear — that's expected
    const reviewCount = await getReviewCount(page);
    if (reviewCount === 0) {
      return {
        feature,
        featureKey,
        passed: true,
        status: "warning",
        message: "Produto sem avaliações — filtro não se aplica",
      };
    }

    // Look for filter icon inside reviews. The filter is a client-only chunk (dynamic, ssr: false),
    // so it can show up well after the sort button under concurrency
    const hasFilter = await pollUntilVisible(
      page,
      REVIEWS_FILTER_ICON_SELECTOR,
      TIMING.reviewHeaderTimeout,
    );

    if (hasFilter) {
      return {
        feature,
        featureKey,
        passed: true,
        status: "pass",
        message: "Botão de filtro de avaliações presente",
      };
    }

    return {
      feature,
      featureKey,
      passed: false,
      status: "fail",
      message: "Botão de filtro não encontrado na seção de avaliações",
    };
  } catch (error) {
    return {
      feature,
      featureKey,
      passed: false,
      status: "error",
      message: `Erro ao verificar filtro: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Check if reviews sort dropdown is present in the reviews section.
 *
 * Structural detection:
 * - Looks for the sort dropdown arrow icon (natds-icons-outlined-navigation-arrowbottom) inside #reviews
 * - Or a button with aria-label for sort functionality
 */
export async function checkReviewSort(page: Page): Promise<CheckResult> {
  const featureKey = "reviewSort";
  const feature = "Ordenação de avaliações";

  try {
    const hasReviews = await pollUntilVisible(page, REVIEWS_CONTAINER_SELECTOR, 20000);

    if (!hasReviews) {
      return resolveMissingReviewsContainer(
        page,
        feature,
        featureKey,
        "Produto sem avaliações — ordenação não se aplica",
      );
    }

    // If product has no reviews, sort dropdown won't appear — that's expected
    const reviewCount = await getReviewCount(page);
    if (reviewCount === 0) {
      return {
        feature,
        featureKey,
        passed: true,
        status: "warning",
        message: "Produto sem avaliações — ordenação não se aplica",
      };
    }

    // Look for sort dropdown arrow icon inside reviews (client-only, like the filter)
    const hasSortIcon = await pollUntilVisible(
      page,
      '#reviews [data-testid="reviews-sort"], #reviews i[class*="natds-icons-outlined-navigation-arrowbottom"]',
      TIMING.reviewHeaderTimeout,
    );

    if (hasSortIcon) {
      return {
        feature,
        featureKey,
        passed: true,
        status: "pass",
        message: "Dropdown de ordenação de avaliações presente",
      };
    }

    // Fallback: look for button with aria-label for sorting
    const hasSortButton = await pollUntilVisible(
      page,
      '#reviews button[aria-label] i[class*="natds-icons"]',
      3000,
    );

    if (hasSortButton) {
      return {
        feature,
        featureKey,
        passed: true,
        status: "pass",
        message: "Botão de ordenação de avaliações presente",
      };
    }

    return {
      feature,
      featureKey,
      passed: false,
      status: "fail",
      message: "Dropdown de ordenação não encontrado na seção de avaliações",
    };
  } catch (error) {
    return {
      feature,
      featureKey,
      passed: false,
      status: "error",
      message: `Erro ao verificar ordenação: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * What the reviews API (/reviews/v2/details) said about photos, read before the checker runs.
 * The PDP makes two calls (seen in every Web capture in src/tests/fixtures/web): the first page of
 * the default list (pageSize=4, `pictures` per review) and, for the media filter, one with
 * `filterMedia=pictures` that lists every review with photos of the product.
 */
export interface CapturedReviewPhotos {
  /** Photos in the first page of the default list (what the screen shows first). */
  firstPagePictures?: number;
  /** Reviews with photos in the whole product (filterMedia=pictures call). */
  photoReviews?: number;
}

export const reviewPhotosCache = new WeakMap<Page, CapturedReviewPhotos>();

type ReviewsBody = { reviews?: { pictures?: unknown[] }[] };

const picturesIn = (reviews: ReviewsBody["reviews"]) =>
  (reviews ?? []).reduce((n, r) => n + (Array.isArray(r.pictures) ? r.pictures.length : 0), 0);

/** Must be called before page.goto. Only the SKU's own calls count (other products' are ignored). */
export function setupReviewPhotosCapture(page: Page, expectedProductId: string): void {
  page.on("response", async (response) => {
    const url = response.url();
    if (!url.includes("/reviews/v2/details") || response.status() !== 200) {
      return;
    }
    let params: URLSearchParams;
    try {
      params = new URL(url).searchParams;
    } catch {
      return;
    }
    if (params.get("productId") !== expectedProductId || (params.get("page") ?? "1") !== "1") {
      return;
    }
    const isMediaCall = params.get("filterMedia") === "pictures";
    const current = reviewPhotosCache.get(page) ?? {};
    // The first call of each kind is the one the page renders first
    if (isMediaCall ? current.photoReviews !== undefined : current.firstPagePictures !== undefined) {
      return;
    }
    try {
      const body = (await response.json()) as ReviewsBody;
      const latest = reviewPhotosCache.get(page) ?? {};
      reviewPhotosCache.set(
        page,
        isMediaCall
          ? { ...latest, photoReviews: (body.reviews ?? []).filter((r) => picturesIn([r]) > 0).length }
          : { ...latest, firstPagePictures: picturesIn(body.reviews) },
      );
    } catch {
      // non-JSON / aborted response
    }
  });
}

/**
 * Check if review photos feature is active.
 *
 * Structural detection:
 * - Checks for review card images (img with h-32 w-32 classes) inside #reviews
 * - The filter icon presence confirms the photos/media feature is enabled
 * - No photo on screen is judged against the reviews API (setupReviewPhotosCapture): fail when the
 *   API's first page has photos, pass when it has none and the filter is there; warning only when
 *   the API wasn't captured
 */
export async function checkReviewPhotos(page: Page): Promise<CheckResult> {
  const featureKey = "reviewPhotos";
  const feature = "Fotos nas avaliações";

  try {
    const hasReviews = await pollUntilVisible(page, REVIEWS_CONTAINER_SELECTOR, 20000);

    if (!hasReviews) {
      return resolveMissingReviewsContainer(
        page,
        feature,
        featureKey,
        "Produto sem avaliações — fotos não se aplicam",
      );
    }

    // If product has no reviews, photos won't appear — that's expected
    const reviewCount = await getReviewCount(page);
    if (reviewCount === 0) {
      return {
        feature,
        featureKey,
        passed: true,
        status: "warning",
        message: "Produto sem avaliações — fotos não se aplicam",
      };
    }

    // Check for review card images (h-32 w-32 thumbnails inside review cards)
    const imgsCount = await page
      .locator(
        '#reviews img[class*="h-32"][class*="w-32"], #reviews img[class*="rounded-micro"]',
      )
      .count()
      .catch(() => 0);
    const hasFilter = await pollUntilVisible(
      page,
      REVIEWS_FILTER_ICON_SELECTOR,
      TIMING.reviewHeaderTimeout,
    );

    const reviewPhotos = {
      count: imgsCount,
      hasFilter: hasFilter,
    };

    if (reviewPhotos.count > 0) {
      return {
        feature,
        featureKey,
        passed: true,
        status: "pass",
        message: `${reviewPhotos.count} foto(s) encontrada(s) nas avaliações`,
        details: { photoCount: reviewPhotos.count },
      };
    }

    // No photo on screen: the reviews API tells "none to show" from "not shown"
    const api = reviewPhotosCache.get(page);
    if (api?.firstPagePictures !== undefined && api.firstPagePictures > 0) {
      return {
        feature,
        featureKey,
        passed: false,
        status: "fail",
        message: `API retorna ${api.firstPagePictures} foto(s) na 1ª página de avaliações, mas nenhuma aparece na tela`,
        details: { photoCount: 0, filterPresent: reviewPhotos.hasFilter, apiFirstPagePictures: api.firstPagePictures, apiPhotoReviews: api.photoReviews },
      };
    }
    if (reviewPhotos.hasFilter && api?.firstPagePictures === 0) {
      return {
        feature,
        featureKey,
        passed: true,
        status: "pass",
        message:
          api.photoReviews === undefined
            ? "Filtro de mídia presente; nenhuma foto na 1ª página de avaliações (API)"
            : api.photoReviews === 0
              ? "Filtro de mídia presente; produto sem avaliações com foto (API)"
              : `Filtro de mídia presente; ${api.photoReviews} avaliação(ões) com foto no produto, nenhuma na 1ª página (API)`,
        details: { photoCount: 0, filterPresent: true, apiFirstPagePictures: 0, apiPhotoReviews: api.photoReviews },
      };
    }

    // API not captured: the filter says the feature is on, but nothing to compare with
    if (reviewPhotos.hasFilter) {
      return {
        feature,
        featureKey,
        passed: true,
        status: "warning",
        message:
          "Feature de fotos habilitada (filtro de mídia presente), mas nenhuma avaliação com foto na página atual (API de avaliações não capturada para comparar)",
        details: { photoCount: 0, filterPresent: true },
      };
    }

    return {
      feature,
      featureKey,
      passed: false,
      status: "fail",
      message:
        "Feature de fotos nas avaliações não detectada (sem fotos e sem filtro de mídia)",
    };
  } catch (error) {
    return {
      feature,
      featureKey,
      passed: false,
      status: "error",
      message: `Erro ao verificar fotos: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Check if review recommendation percentage is displayed.
 *
 * Structural detection:
 * - Looks for the green chip (.bg-success) with percentage text
 * - The recommendation shows "X% recomendam" near the review summary area
 * - Requires product to have enough reviews (min_count: 4) and percentage > 0
 */
export async function checkReviewRecommendation(
  page: Page,
): Promise<CheckResult> {
  const featureKey = "reviewRecommendation";
  const feature = "Recomendação de avaliações";

  try {
    // Wait for the chip to appear — reviews load async so querySelector fires too early.
    // The chip uses .bg-success (NCF SSR / Tailwind) or aria-label with "recomendam".
    const chipVisible = await pollUntilVisible(
      page,
      ".bg-success",
      15000,
    );
    const chipLocator = page
      .locator(".bg-success")
      .filter({ hasText: /\d+%/ })
      .first();

    if (chipVisible) {
      const chipText = (await chipLocator.textContent().catch(() => "")) ?? "";
      const percentMatch = chipText.match(/(\d+)%/);
      const percentage = percentMatch ? parseInt(percentMatch[1]) : 0;

      const labelEl = chipLocator.locator("xpath=..");
      const labelText = await labelEl.textContent().catch(() => "");

      if (percentage > 0) {
        return {
          feature,
          featureKey,
          passed: true,
          status: "pass",
          message: `${percentage}% de recomendação exibido`,
          details: {
            percentage,
            text: labelText?.trim().substring(0, 60),
          },
        };
      }
    }

    // Fallback: aria-label approach (parent div wraps chip + label text)
    const ariaChip = page
      .locator("[aria-label*='recomendam'], [aria-label*='recomiendan'], [aria-label*='recomiendan']")
      .first();
    const ariaVisible = await ariaChip
      .isVisible({ timeout: 2000 })
      .catch(() => false);

    if (ariaVisible) {
      const ariaLabel = await ariaChip.getAttribute("aria-label").catch(() => "");
      const percentMatch = ariaLabel?.match(/(\d+)%/);
      const percentage = percentMatch ? parseInt(percentMatch[1]) : 0;
      if (percentage > 0) {
        return {
          feature,
          featureKey,
          passed: true,
          status: "pass",
          message: `${percentage}% de recomendação exibido`,
          details: { percentage, text: ariaLabel?.substring(0, 60) },
        };
      }
    }

    // Check if reviews exist but recommendation doesn't appear
    // (might not meet min_count threshold or percentage is 0)
    const reviewsExist = await page
      .locator('[data-testid="reviews-component"], #reviews')
      .first()
      .isVisible({ timeout: 3000 })
      .catch(() => false);

    if (reviewsExist) {
      // Check total review count from the summary area (not just visible cards)
      // The summary shows "N avaliações" / "N opiniones" which is the total count
      const reviewCount = await getReviewCount(page);

      if (reviewCount <= 4) {
        return {
          feature,
          featureKey,
          passed: true,
          status: "warning",
          message: `Recomendação não exibida (${reviewCount} avaliação(ões), mínimo necessário: >4)`,
          details: { reviewCount, minRequired: 4 },
        };
      }
    }

    return {
      feature,
      featureKey,
      passed: false,
      status: "fail",
      message: "Chip de recomendação não encontrado",
    };
  } catch (error) {
    return {
      feature,
      featureKey,
      passed: false,
      status: "error",
      message: `Erro ao verificar recomendação: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
