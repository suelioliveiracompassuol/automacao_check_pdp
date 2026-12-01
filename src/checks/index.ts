/**
 * Feature Check Modules
 * Export all individual feature checkers
 */

export { checkReviews } from "./reviews.js";
export { checkAiReviewSummary } from "./aiReviewSummary.js";
export {
  checkReviewFilter,
  checkReviewSort,
  checkReviewPhotos,
  checkReviewRecommendation,
  setupReviewPhotosCapture,
} from "./reviewFeatures.js";
export {
  checkBrandShowcase,
  checkRecommendationShowcase,
} from "./showcases.js";
export { checkShopTheSet } from "./shopTheSet.js";
export { checkImages } from "./media.js";
export {
  checkRatingConsistency,
  setupRatingConsistencyCapture,
  captureRatingFromDOM,
} from "./ratingConsistency.js";
export { checkRating } from "./rating.js";
export { checkAddToCart } from "./addToCart.js";
export { checkFavoriteButton } from "./favoriteButton.js";
export {
  checkProductVariations,
  setupProductVariationsCapture,
} from "./productVariations.js";
export { checkContentBanners } from "./contentBanners.js";
export { checkCoupons } from "./coupons.js";
export { checkGiftModule } from "./giftModule.js";
export {
  checkTopRatedBadge,
  checkMinStockBadge,
  setupProductBadgesCapture,
} from "./productBadges.js";
