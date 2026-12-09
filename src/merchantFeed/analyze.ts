import { parseChannelLink, parseFeedItems } from "./parseFeed.js";
import type {
  FeedFieldRequirement,
  FeedFieldStats,
  FeedItem,
  FeedItemSummary,
  FeedRule,
  FeedRuleKey,
  FeedRuleResult,
  MerchantFeedReport,
} from "./types.js";
import type { ImageSizes } from "./imageSize.js";

/**
 * Completeness and Merchant Center rules for the Google feed, using the feed alone (no
 * catalog, no browser). Limits and requirements follow Google's product data specification.
 */

/**
 * How the Merchant Center treats each tag the feed sends. Only tags actually in the file are
 * analyzed: tags the SFCC job never sends (mpn, identifier_exists, item_group_id...) are left out.
 */
export const FEED_FIELD_REQUIREMENTS: Record<string, FeedFieldRequirement> = {
  id: "required",
  title: "required",
  description: "required",
  link: "required",
  image_link: "required",
  availability: "required",
  price: "required",
  // Filled in the Merchant Center (feed rules), not in the file: empty here is expected.
  brand: "merchantCenter",
  // Optional for new products (answer/7052112, answer/6324469).
  condition: "optional",
  // "Depende (altamente recomendado se disponível)" (answer/7052112, answer/6324461).
  gtin: "dependent",
  sale_price: "optional",
  // Opcional (answer/7052112).
  additional_image_link: "optional",
  // Optional: Google assigns a category itself (answer/6324436).
  google_product_category: "optional",
  custom_label_0: "optional",
};

/** Required tags covered by missingRequired (brand is filled in the Merchant Center, not here). */
const REQUIRED_TAGS = [
  "id",
  "title",
  "description",
  "link",
  "image_link",
  "availability",
  "price",
];

/** answer/6324448 documents in_stock, out_of_stock, preorder, backorder; the feed sends "in stock". */
const VALID_AVAILABILITY = new Set([
  "in_stock",
  "out_of_stock",
  "preorder",
  "backorder",
  "in stock",
  "out of stock",
]);

const isInStock = (availability: string): boolean =>
  availability === "in_stock" || availability === "in stock";

export const TITLE_MAX = 150;

/**
 * Opportunities come from the "Prioritization list" Google gave the team (category "4. Increase
 * Impressions"). The help pages have no such minimum (answer/6324415 only caps the title at 150,
 * answer/6324468 the description at 5,000): the thresholds and benchmarks are from that list.
 */
export const OPPORTUNITY_SOURCE = "Fonte: Prioritization list do Google (snapshot 20261029)";
export const DESCRIPTION_MIN = 500;
export const TITLE_MIN = 30;
export const IMAGE_MIN = 1500;

export const FEED_RULES: FeedRule[] = [
  {
    key: "missingRequired",
    label: "Campo obrigatório vazio",
    description:
      "Falta título, descrição, link, imagem, preço ou disponibilidade (ou a disponibilidade tem um valor que o Google não aceita). O item é reprovado.",
    severity: "error",
    fields: REQUIRED_TAGS.map((t) => `g:${t}`),
  },
  {
    key: "missingGtin",
    label: "Sem GTIN",
    description:
      "g:gtin vazio. O Google recomenda enviar o GTIN de todo produto que tem um atribuído pelo fabricante: sem ele a visibilidade pode ser limitada. Produto de marca própria sem GTIN não deve enviar um (answer/6324461).",
    severity: "warning",
    fields: ["g:gtin"],
  },
  {
    key: "invalidGtin",
    label: "GTIN inválido",
    description:
      "O GTIN não tem 8, 12, 13 ou 14 dígitos, o dígito verificador não confere ou está num intervalo restrito (02, 04, 2) ou de cupom (05, 98, 99) (answer/6324461).",
    severity: "error",
    fields: ["g:gtin"],
  },
  {
    key: "duplicateGtin",
    label: "GTIN repetido",
    description:
      "O mesmo GTIN em mais de um item, inclusive num produto pai e na sua variação. Cada produto e cada variação tem o seu próprio GTIN; não envie mais de um produto com o mesmo GTIN (answer/6324461).",
    severity: "error",
    fields: ["g:gtin"],
  },
  {
    key: "duplicateId",
    label: "ID repetido",
    description:
      "O mesmo g:id em mais de um item: o id precisa ser único (answer/6324405).",
    severity: "error",
    fields: ["g:id"],
  },
  {
    key: "invalidPrice",
    label: "Preço inválido",
    description:
      'Preço ou preço promocional fora do formato "valor moeda ISO 4217" (ex.: 139.60 BRL) (answer/6324371).',
    severity: "error",
    fields: ["g:price", "g:sale_price"],
  },
  {
    key: "salePriceNotLower",
    label: "Promoção não é menor que o preço",
    description:
      "g:sale_price igual ou maior que g:price: o preço promocional precisa ser menor que o preço (answer/6324471).",
    severity: "error",
    fields: ["g:price", "g:sale_price"],
  },
  {
    key: "linkMismatch",
    label: "Link do produto",
    description:
      "O link não começa com http:// ou https:// ou não é do domínio da loja (o domínio verificado no Merchant Center) (answer/6324416).",
    severity: "error",
    fields: ["g:link"],
  },
  {
    key: "imageLink",
    label: "Link da imagem",
    description:
      "Imagem principal ou adicional que não começa com http:// ou https:// (answer/6324350, answer/6324370).",
    severity: "error",
    fields: ["g:image_link", "g:additional_image_link"],
  },
  {
    key: "longTitle",
    label: `Título com mais de ${TITLE_MAX} caracteres`,
    description: `O título aceita de 1 a ${TITLE_MAX} caracteres; acima disso o Google corta o texto (answer/6324415).`,
    severity: "warning",
    fields: ["g:title"],
  },
  {
    key: "descriptionLength",
    label: `Descrição com menos de ${DESCRIPTION_MIN} caracteres`,
    description: `Oportunidade do Google: o item não é reprovado, mas descrições curtas tendem a ter menos impressões. Conta só o texto (as tags HTML não entram). ${OPPORTUNITY_SOURCE}.`,
    severity: "opportunity",
    fields: ["g:description"],
    metric: `% items with description length >= ${DESCRIPTION_MIN}`,
    benchmark: 80,
  },
  {
    key: "titleLength",
    label: `Título com menos de ${TITLE_MIN} caracteres`,
    description: `Oportunidade do Google: o item não é reprovado, mas títulos curtos tendem a ter menos impressões. Costumam ser variantes (tons) com o mesmo nome: cor ou tamanho no título os diferencia. ${OPPORTUNITY_SOURCE}.`,
    severity: "opportunity",
    fields: ["g:title"],
    metric: `% items with title length >= ${TITLE_MIN}`,
    benchmark: 97,
  },
  {
    key: "imageQuality",
    label: `Imagem principal menor que ${IMAGE_MIN}×${IMAGE_MIN}`,
    description: `Oportunidade do Google: o item não é reprovado, mas imagens menores tendem a ter menos impressões. Mede largura e altura da g:image_link. ${OPPORTUNITY_SOURCE}.`,
    severity: "opportunity",
    fields: ["g:image_link"],
    metric: `% items with image quality >= ${IMAGE_MIN}x${IMAGE_MIN}`,
    benchmark: 55,
  },
];

/** Text the shopper reads: tags removed, entities decoded, whitespace collapsed. */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, name: string) => {
      const lower = name.toLowerCase();
      if (lower[0] === "#") {
        const code = lower[1] === "x" ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : " ";
      }
      return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[lower];
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Characters as a person counts them (code points: an accent or emoji is one). */
const charCount = (text: string): number => [...text].length;

const first = (item: FeedItem, tag: string): string =>
  item.fields[tag]?.[0] ?? "";
const all = (item: FeedItem, tag: string): string[] =>
  (item.fields[tag] ?? []).filter(Boolean);

/** "139.6BRL", "139.60 BRL" → {value, currency}; null when the format is wrong. */
export function parsePrice(
  text: string,
): { value: number; currency: string } | null {
  const match = /^(\d+(?:\.\d+)?)\s*([A-Z]{3})$/.exec(text.trim());
  return match ? { value: Number(match[1]), currency: match[2] } : null;
}

/** Restricted (02, 04, 2) and coupon (05, 98, 99) GS1 prefixes, answer/6324461. */
const BLOCKED_GTIN_PREFIXES = ["02", "04", "2", "05", "98", "99"];

/**
 * GTIN-8/12/13/14 with a valid check digit and outside the restricted and coupon ranges
 * (answer/6324461). Spaces and dashes are accepted and ignored, as the spec says. The prefixes
 * are checked on the 13-digit form (a GTIN-12 gets a leading 0, a GTIN-14 loses a leading 0).
 */
export function isValidGtin(raw: string): boolean {
  const gtin = raw.replace(/[\s-]/g, "");
  if (!/^(\d{8}|\d{12,14})$/.test(gtin)) {
    return false;
  }
  const gtin13 =
    gtin.length === 12
      ? `0${gtin}`
      : gtin.length === 14 && gtin.startsWith("0")
        ? gtin.slice(1)
        : gtin;
  if (
    gtin13.length === 13 &&
    BLOCKED_GTIN_PREFIXES.some((prefix) => gtin13.startsWith(prefix))
  ) {
    return false;
  }
  const digits = gtin.split("").map(Number);
  const check = digits.pop() as number;
  const sum = digits
    .reverse()
    .reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

function fieldStats(items: FeedItem[]): FeedFieldStats[] {
  const tags: string[] = [];
  for (const item of items) {
    for (const tag of Object.keys(item.fields)) {
      if (!tags.includes(tag)) {
        tags.push(tag);
      }
    }
  }
  return tags.map((tag) => {
    const counts = new Map<string, number>();
    let present = 0;
    let filled = 0;
    for (const item of items) {
      if (item.fields[tag]) {
        present++;
      }
      const value = first(item, tag);
      if (all(item, tag).length > 0) {
        filled++;
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      tag,
      requirement: FEED_FIELD_REQUIREMENTS[tag] ?? "optional",
      present,
      filled,
      empty: items.length - filled,
      distinctValues: counts.size,
      // Only when one value dominates (a category or label that is the same for everyone).
      ...(top && top[1] > filled / 2 && top[0].length <= 200
        ? { topValue: { value: top[0], count: top[1] } }
        : {}),
    };
  });
}

/**
 * The same GTIN in any of its forms (GTIN-12 "0" + 12 digits = GTIN-13 = GTIN-14 with leading
 * zeros): digits only, padded to 14. Empty for an empty or invalid GTIN: an invalid one already
 * fails invalidGtin, and a placeholder repeated on many items (e.g. "0000000000000") must not
 * also become one huge duplicate group.
 */
function gtinKey(raw: string): string {
  return isValidGtin(raw) ? raw.replace(/[\s-]/g, "").padStart(14, "0") : "";
}

/** At most this many other ids in a duplicateGtin detail (details stay in the Firestore document). */
const MAX_IDS_IN_DETAIL = 5;

function listIds(ids: string[]): string {
  const shown = ids.slice(0, MAX_IDS_IN_DETAIL).join(", ");
  return ids.length > MAX_IDS_IN_DETAIL ? `${shown} e mais ${ids.length - MAX_IDS_IN_DETAIL}` : shown;
}

/** Ids that appear in more than one group of `key` (same title, same GTIN...). */
function groupBy(
  items: FeedItem[],
  key: (item: FeedItem) => string,
): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const item of items) {
    const value = key(item);
    if (value) {
      const group = groups.get(value);
      if (group) {
        group.push(first(item, "id"));
      } else {
        groups.set(value, [first(item, "id")]);
      }
    }
  }
  return groups;
}

/** Same host as the store (http or https: the spec accepts both). */
function sameHost(link: string, store: string): boolean {
  try {
    return new URL(link).host === new URL(store).host;
  } catch {
    return false;
  }
}

export interface FeedMeta {
  operation: string;
  fetchedAt: string;
  source: MerchantFeedReport["source"];
}

export function analyzeFeedItems(
  items: FeedItem[],
  meta: FeedMeta,
  storeLink?: string,
  imageSizes?: ImageSizes,
): MerchantFeedReport {
  const hits = new Map<
    FeedRuleKey,
    { ids: Set<string>; details: Record<string, string> }
  >(FEED_RULES.map((r) => [r.key, { ids: new Set<string>(), details: {} }]));
  const flag = (rule: FeedRuleKey, id: string, detail?: string) => {
    const hit = hits.get(rule)!;
    hit.ids.add(id);
    if (detail) {
      hit.details[id] = detail;
    }
  };

  const ids = groupBy(items, (i) => first(i, "id"));
  const gtins = groupBy(items, (i) => gtinKey(first(i, "gtin")));
  const shortness = new Map<string, number>();
  let imagesMeasured = 0;
  const store = storeLink?.replace(/\/+$/, "");

  items.forEach((item, index) => {
    // An item without id still has to be listed somewhere.
    const id = first(item, "id") || `(sem id, item ${index + 1})`;

    const missing = REQUIRED_TAGS.filter((tag) => !first(item, tag)).map(
      (t) => `g:${t}`,
    );
    const availability = first(item, "availability");
    if (availability && !VALID_AVAILABILITY.has(availability)) {
      missing.push(`g:availability="${availability}"`);
    }
    if (missing.length > 0) {
      flag("missingRequired", id, missing.join(", "));
    }

    const gtin = first(item, "gtin");
    if (!gtin) {
      flag("missingGtin", id);
    }
    if (gtin && !isValidGtin(gtin)) {
      flag("invalidGtin", id, `GTIN ${gtin}`);
    }
    const key = gtinKey(gtin);
    const sameGtin = key ? (gtins.get(key) ?? []).filter((other) => other !== id) : [];
    if (sameGtin.length > 0) {
      flag("duplicateGtin", id, `GTIN ${gtin} também em ${listIds(sameGtin)}`);
    }
    if (first(item, "id") && (ids.get(id)?.length ?? 0) > 1) {
      flag("duplicateId", id, `${ids.get(id)!.length} itens com este id`);
    }

    const priceText = first(item, "price");
    const saleText = first(item, "sale_price");
    const price = priceText ? parsePrice(priceText) : null;
    const sale = saleText ? parsePrice(saleText) : null;
    const badPrices = [
      priceText && !price ? `price "${priceText}"` : "",
      saleText && !sale ? `sale_price "${saleText}"` : "",
    ].filter(Boolean);
    if (badPrices.length > 0) {
      flag("invalidPrice", id, badPrices.join(", "));
    }
    if (price && sale && sale.value >= price.value) {
      flag(
        "salePriceNotLower",
        id,
        `price ${priceText} · sale_price ${saleText}`,
      );
    }

    const link = first(item, "link");
    if (link) {
      const problems = [
        !/^https?:\/\//.test(link) ? "não começa com http(s)://" : "",
        store && !sameHost(link, store) ? `fora de ${store}` : "",
      ].filter(Boolean);
      if (problems.length > 0) {
        flag("linkMismatch", id, problems.join(", "));
      }
    }

    const insecure = [
      first(item, "image_link"),
      ...all(item, "additional_image_link"),
    ].filter((url) => url && !/^https?:\/\//.test(url));
    if (insecure.length > 0) {
      flag("imageLink", id, insecure[0]);
    }

    const title = first(item, "title");
    if (title.length > TITLE_MAX) {
      flag("longTitle", id, `${title.length} caracteres`);
    }

    // Opportunities: detail "N caracteres", so the list shows how far each item is.
    const descriptionLength = charCount(plainText(first(item, "description")));
    if (descriptionLength < DESCRIPTION_MIN) {
      shortness.set(id, descriptionLength);
      flag("descriptionLength", id, `${descriptionLength} caracteres`);
    }
    const titleLength = charCount(title);
    if (titleLength < TITLE_MIN) {
      flag("titleLength", id, `${titleLength} caracteres`);
    }
    const image = imageSizes?.get(first(item, "image_link"));
    if (image) {
      imagesMeasured++;
      if (image.width < IMAGE_MIN || image.height < IMAGE_MIN) {
        flag("imageQuality", id, `${image.width}×${image.height}`);
      }
    }
  });

  const rules: FeedRuleResult[] = FEED_RULES.map((rule) => {
    const { ids: idSet, details } = hits.get(rule.key)!;
    let ruleIds = [...idSet];
    if (rule.key === "descriptionLength") {
      // Closest to the minimum first: the quickest wins for the content team.
      ruleIds = ruleIds.sort((x, y) => (shortness.get(y) ?? 0) - (shortness.get(x) ?? 0));
    }
    const result: FeedRuleResult = Object.keys(details).length > 0
      ? { ...rule, ids: ruleIds, details }
      : { ...rule, ids: ruleIds };
    if (rule.key === "imageQuality") {
      if (!imageSizes) {
        result.skipped = true;
      } else if (imagesMeasured < items.length) {
        result.evaluated = imagesMeasured;
      }
    }
    return result;
  });

  const flagged = new Set(rules.flatMap((r) => r.ids));
  const badLinks = new Set(hits.get("linkMismatch")!.ids);
  const summaries: Record<string, FeedItemSummary> = {};
  items.forEach((item, index) => {
    const id = first(item, "id") || `(sem id, item ${index + 1})`;
    if (flagged.has(id) && !summaries[id]) {
      summaries[id] = {
        title: first(item, "title"),
        inStock: isInStock(first(item, "availability")),
        // The full link only when it is the problem; the others are built from storeLink and the
        // id (the PDP resolves by the SKU, whatever the slug), which keeps the document small.
        ...(badLinks.has(id) ? { link: first(item, "link") } : {}),
      };
    }
  });

  return {
    ...meta,
    ...(store ? { storeLink: store } : {}),
    totalItems: items.length,
    inStock: items.filter((i) => isInStock(first(i, "availability"))).length,
    fields: fieldStats(items),
    rules,
    items: summaries,
  };
}

export function analyzeFeed(
  xml: string,
  meta: FeedMeta,
  imageSizes?: ImageSizes,
): MerchantFeedReport {
  return analyzeFeedItems(parseFeedItems(xml), meta, parseChannelLink(xml), imageSizes);
}
