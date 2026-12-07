/**
 * Unit tests for the Google Merchant Center feed analysis (merchantFeed/) — no browser, no network.
 */

import { test, expect } from "@playwright/test";
import { analyzeFeed, isValidGtin, parsePrice } from "../merchantFeed/analyze.js";
import { parseChannelLink, parseFeedItems } from "../merchantFeed/parseFeed.js";
import type { FeedRuleKey, MerchantFeedReport } from "../merchantFeed/types.js";

const META = {
  operation: "natura-BR",
  fetchedAt: "2026-12-04T10:00:00.000Z",
  source: { file: "/Impex/merchantCenter/NatBrazil/googleMerchantCenter.xml", bytes: 1 },
};

const cdata = (v: string) => `<![CDATA[${v}]]>`;

/** A complete, valid item; each test overrides (or removes, with null) one tag. */
function item(overrides: Record<string, string | null> = {}): string {
  const id = overrides.id ?? "NATBRA-273743";
  const tags: Record<string, string | null> = {
    id,
    title: "Kit Sabonete em Barra Puro Vegetal Tododia (4 caixas)",
    description: "Sabonetes em barra para limpar profundamente e perfumar a pele.",
    link: `https://www.natura.com.br/p/kit-sabonete/${id}`,
    condition: "new",
    image_link: `https://production.na01.natura.com/Produtos/${id}_1.jpg`,
    availability: "in stock",
    price: "139.6BRL",
    sale_price: "118.66BRL",
    gtin: "7891033110018",
    custom_label_0: "Tododia",
    brand: "Natura",
    google_product_category: "473",
    ...overrides,
  };
  const body = Object.entries(tags)
    .filter(([, v]) => v !== null)
    .map(([k, v]) => `<g:${k}>${cdata(v as string)}</g:${k}>`)
    .join("");
  return `<item>${body}</item>`;
}

const feed = (...items: string[]) =>
  `<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0"><channel><title>${cdata("")}</title><link>${cdata("https://www.natura.com.br")}</link>${items.join("\n")}</channel></rss>`;

const analyze = (...items: string[]): MerchantFeedReport => analyzeFeed(feed(...items), META);

const idsOf = (report: MerchantFeedReport, rule: FeedRuleKey): string[] =>
  report.rules.find((r) => r.key === rule)!.ids;

const brokenRules = (report: MerchantFeedReport): FeedRuleKey[] =>
  report.rules.filter((r) => r.ids.length > 0).map((r) => r.key);

test.describe("Feed do Merchant Center: leitura do XML", () => {
  test("lê CDATA, texto com entidades, tag vazia e tag repetida", () => {
    const xml = feed(
      `<item><g:id>NATBRA-1</g:id><g:title>Shampoo &amp; Condicionador &#233;</g:title><g:brand/><g:additional_image_link>${cdata("https://a/1.jpg")}</g:additional_image_link><g:additional_image_link>${cdata("https://a/2.jpg")}</g:additional_image_link></item>`,
    );
    const [parsed] = parseFeedItems(xml);
    expect(parsed.fields.id).toEqual(["NATBRA-1"]);
    expect(parsed.fields.title).toEqual(["Shampoo & Condicionador é"]);
    expect(parsed.fields.brand).toEqual([""]);
    expect(parsed.fields.additional_image_link).toEqual(["https://a/1.jpg", "https://a/2.jpg"]);
    expect(parseChannelLink(xml)).toBe("https://www.natura.com.br");
  });

  test("preço e GTIN", () => {
    expect(parsePrice("139.6BRL")).toEqual({ value: 139.6, currency: "BRL" });
    expect(parsePrice("139.60 BRL")).toEqual({ value: 139.6, currency: "BRL" });
    expect(parsePrice("R$ 139,60")).toBeNull();
    expect(isValidGtin("7891033110018")).toBe(true);
    expect(isValidGtin("7908240826332")).toBe(true);
    expect(isValidGtin("7891033110015")).toBe(false);
    expect(isValidGtin("12345")).toBe(false);
    // Espaços e traços são aceitos e ignorados (answer/6324461).
    expect(isValidGtin("789-1033 110018")).toBe(true);
    // Intervalos restritos (2) e de cupom (98, 99) com dígito verificador válido.
    expect(isValidGtin("2000000000008")).toBe(false);
    expect(isValidGtin("9800000000004")).toBe(false);
  });
});

test.describe("Feed do Merchant Center: completude e regras", () => {
  test("item completo não gera problema e não entra na lista de itens", () => {
    const report = analyze(item());
    expect(brokenRules(report)).toEqual([]);
    expect(report.items).toEqual({});
    expect(report.totalItems).toBe(1);
    expect(report.inStock).toBe(1);
    expect(report.storeLink).toBe("https://www.natura.com.br");
  });

  test("completude por campo, só das tags que o feed envia", () => {
    const report = analyze(item(), item({ id: "NATBRA-2", gtin: "", brand: "", sale_price: null }));
    const field = (tag: string) => report.fields.find((f) => f.tag === tag)!;
    expect(field("gtin")).toMatchObject({ present: 2, filled: 1, empty: 1, requirement: "dependent" });
    expect(field("sale_price")).toMatchObject({ present: 1, filled: 1, empty: 1 });
    expect(field("brand")).toMatchObject({ present: 2, filled: 1, requirement: "merchantCenter" });
    expect(report.fields.find((f) => f.tag === "item_group_id")).toBeUndefined();
    expect(report.fields.map((f) => f.tag)).not.toContain("mpn");
    expect(field("google_product_category")).toMatchObject({
      distinctValues: 1,
      topValue: { value: "473", count: 2 },
    });
  });

  test("marca vazia não é problema (preenchida no Merchant Center); sem GTIN é alerta; obrigatório faltando é erro", () => {
    const report = analyze(item({ brand: "", gtin: "", description: "", availability: "talvez" }));
    expect(report.rules.some((r) => r.fields.includes("g:brand"))).toBe(false);
    expect(idsOf(report, "missingGtin")).toEqual(["NATBRA-273743"]);
    expect(report.rules.find((r) => r.key === "missingGtin")!.severity).toBe("warning");
    const missing = report.rules.find((r) => r.key === "missingRequired")!;
    expect(missing.details?.["NATBRA-273743"]).toBe('g:description, g:availability="talvez"');
  });

  test("GTIN inválido; o mesmo GTIN no pai e na variação não é problema (é o mesmo produto)", () => {
    const report = analyze(
      item({ gtin: "7891033110015" }),
      item({ id: "NATBRA-PAI95773", gtin: "7908240826332" }),
      item({ id: "NATBRA-95773", gtin: "7908240826332" }),
    );
    expect(idsOf(report, "invalidGtin")).toEqual(["NATBRA-273743"]);
    expect(report.rules.some((r) => r.key === ("duplicateGtin" as FeedRuleKey))).toBe(false);
    expect(report.items["NATBRA-95773"]).toBeUndefined();
  });

  test("disponibilidade: aceita o valor documentado (in_stock) e o enviado hoje (in stock)", () => {
    const report = analyze(item({ availability: "in_stock" }), item({ id: "NATBRA-2", availability: "in stock" }));
    expect(brokenRules(report)).toEqual([]);
    expect(report.inStock).toBe(2);
  });

  test("id repetido", () => {
    expect(idsOf(analyze(item(), item()), "duplicateId")).toEqual(["NATBRA-273743"]);
  });

  test("preço inválido e promoção não menor que o preço", () => {
    expect(idsOf(analyze(item({ price: "R$ 10" })), "invalidPrice")).toEqual(["NATBRA-273743"]);
    const report = analyze(item({ sale_price: "139.6BRL" }));
    expect(idsOf(report, "salePriceNotLower")).toEqual(["NATBRA-273743"]);
  });

  test("link fora do domínio ou sem http(s) guarda o link; imagem sem http(s)", () => {
    const report = analyze(
      item({ link: "https://outra.com/p/x/NATBRA-9" }),
      item({ id: "NATBRA-2", image_link: "ftp://img/1.jpg" }),
      item({ id: "NATBRA-3", link: "www.natura.com.br/p/x/NATBRA-3" }),
      // http é aceito pela especificação, e o link não precisa terminar no id.
      item({ id: "NATBRA-4", link: "http://www.natura.com.br/p/x", image_link: "http://img/4.jpg" }),
    );
    const link = report.rules.find((r) => r.key === "linkMismatch")!;
    expect(link.ids).toEqual(["NATBRA-273743", "NATBRA-3"]);
    expect(link.details?.["NATBRA-273743"]).toBe("fora de https://www.natura.com.br");
    expect(link.details?.["NATBRA-3"]).toBe("não começa com http(s)://, fora de https://www.natura.com.br");
    expect(report.items["NATBRA-273743"].link).toBe("https://outra.com/p/x/NATBRA-9");
    expect(idsOf(report, "imageLink")).toEqual(["NATBRA-2"]);
    expect(report.items["NATBRA-2"].link).toBeUndefined();
    expect(report.items["NATBRA-4"]).toBeUndefined();
  });

  test("título longo; título curto e título igual entre variações não são problema", () => {
    const report = analyze(
      item({ title: "x".repeat(151) }),
      item({ id: "NATBRA-2", title: "Batom Matte Faces" }),
      item({ id: "NATBRA-3", title: "Batom Matte Faces" }),
    );
    expect(idsOf(report, "longTitle")).toEqual(["NATBRA-273743"]);
    // Acima de 150 o Google corta o título: alerta, não reprovação (answer/6324415).
    expect(report.rules.find((r) => r.key === "longTitle")!.severity).toBe("warning");
    // O Google não tem tamanho mínimo de título (só de 1 a 150 caracteres).
    expect(report.rules.some((r) => r.key === ("shortTitle" as FeedRuleKey))).toBe(false);
    // Variações levam o nome do pai (o que muda é a cor): mesmo título não vira regra.
    expect(report.rules.some((r) => r.key === ("duplicateTitle" as FeedRuleKey))).toBe(false);
  });

  test("produto pai no feed não é problema", () => {
    const report = analyze(item({ id: "NATBRA-PAI243260" }), item({ id: "NATBRA-243260" }));
    expect(report.rules.some((r) => r.key === ("parentItem" as FeedRuleKey))).toBe(false);
    expect(report.items).toEqual({});
  });

  test("HTML e caractere invisível na descrição e custom_label vazio não são problema", () => {
    const zeroWidth = String.fromCharCode(0x200b);
    const report = analyze(
      item({ description: "<p><strong>•</strong> sabonete</p>" }),
      item({ id: "NATBRA-2", description: `<p>sabonete${zeroWidth} puro</p>`, custom_label_0: "" }),
    );
    expect(brokenRules(report)).toEqual([]);
    // custom_label é opcional (answer/6324473): não há regra para ele.
    expect(report.rules.some((r) => r.fields.includes("g:custom_label_0"))).toBe(false);
  });

  test("item sem id ainda aparece nos problemas", () => {
    const report = analyze(item({ id: "" }));
    expect(idsOf(report, "missingRequired")).toEqual(["(sem id, item 1)"]);
  });
});
