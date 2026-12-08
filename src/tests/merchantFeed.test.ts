/**
 * Unit tests for the Google Merchant Center feed analysis (merchantFeed/) — no browser, no network.
 */

import { test, expect } from "@playwright/test";
import { analyzeFeed, FEED_RULES, isValidGtin, parsePrice, plainText } from "../merchantFeed/analyze.js";
import { imageDimensions } from "../merchantFeed/imageSize.js";
import { parseChannelLink, parseFeedItems } from "../merchantFeed/parseFeed.js";
import type { FeedRuleKey, MerchantFeedReport } from "../merchantFeed/types.js";

const META = {
  operation: "natura-BR",
  fetchedAt: "2026-12-04T10:00:00.000Z",
  source: { file: "/Impex/merchantCenter/NatBrazil/googleMerchantCenter.xml", bytes: 1 },
};

const cdata = (v: string) => `<![CDATA[${v}]]>`;

/**
 * A valid GTIN-13 of its own for each id (the same GTIN on two items is an error), with
 * 7891033110018 for the default item.
 */
function gtinFor(id: string): string {
  if (id === "NATBRA-273743") {
    return "7891033110018";
  }
  let hash = 0;
  for (const char of id) {
    hash = (hash * 31 + char.charCodeAt(0)) % 1_000_000_000;
  }
  const body = `789${String(hash).padStart(9, "0")}`;
  const sum = [...body].reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

/** A complete, valid item; each test overrides (or removes, with null) one tag. */
function item(overrides: Record<string, string | null> = {}): string {
  const id = overrides.id ?? "NATBRA-273743";
  const tags: Record<string, string | null> = {
    id,
    title: "Kit Sabonete em Barra Puro Vegetal Tododia (4 caixas)",
    // 500+ characters of text, so a complete item also meets Google's description metric.
    description: "Sabonetes em barra para limpar profundamente e perfumar a pele. ".repeat(8),
    link: `https://www.natura.com.br/p/kit-sabonete/${id}`,
    condition: "new",
    image_link: `https://production.na01.natura.com/Produtos/${id}_1.jpg`,
    availability: "in stock",
    price: "139.6BRL",
    sale_price: "118.66BRL",
    gtin: gtinFor(id),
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

/** Rules with items, except Google's opportunities (not problems; tested on their own). */
const brokenRules = (report: MerchantFeedReport): FeedRuleKey[] =>
  report.rules.filter((r) => r.ids.length > 0 && r.severity !== "opportunity").map((r) => r.key);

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

  test("GTIN inválido; o mesmo GTIN no pai e na variação é erro (cada um tem o seu GTIN)", () => {
    // Caso real do feed Natura BR: o pai NATBRA-PAI95773 e a variação NATBRA-95773 com o mesmo GTIN.
    const report = analyze(
      item({ gtin: "7891033110015" }),
      item({ id: "NATBRA-PAI95773", gtin: "7908240826332" }),
      item({ id: "NATBRA-95773", gtin: "07908240826332" }),
      item({ id: "NATBRA-2", gtin: "" }),
      item({ id: "NATBRA-3", gtin: "" }),
    );
    expect(idsOf(report, "invalidGtin")).toEqual(["NATBRA-273743"]);
    const duplicate = report.rules.find((r) => r.key === "duplicateGtin")!;
    expect(duplicate.severity).toBe("error");
    expect(duplicate.description).toContain("answer/6324461");
    // A forma GTIN-14 com zero à esquerda é o mesmo GTIN; GTIN vazio não conta como repetido.
    expect(duplicate.ids).toEqual(["NATBRA-PAI95773", "NATBRA-95773"]);
    expect(duplicate.details).toEqual({
      "NATBRA-PAI95773": "GTIN 7908240826332 também em NATBRA-95773",
      "NATBRA-95773": "GTIN 07908240826332 também em NATBRA-PAI95773",
    });
    expect(report.items["NATBRA-95773"]).toBeDefined();
  });

  test("GTIN repetido em muitos itens: o detalhe lista só 5 ids; GTIN inválido repetido não vira grupo", () => {
    const shared = Array.from({ length: 8 }, (_, i) => item({ id: `NATBRA-${i + 1}`, gtin: "7908240826332" }));
    const placeholder = "1234567890120";
    expect(isValidGtin(placeholder)).toBe(false);
    const filler = Array.from({ length: 3 }, (_, i) => item({ id: `NATBRA-${i + 20}`, gtin: placeholder }));
    const report = analyze(...shared, ...filler);
    const duplicate = report.rules.find((r) => r.key === "duplicateGtin")!;
    expect(duplicate.ids).toHaveLength(8);
    expect(duplicate.details!["NATBRA-1"]).toBe(
      "GTIN 7908240826332 também em NATBRA-2, NATBRA-3, NATBRA-4, NATBRA-5, NATBRA-6 e mais 2",
    );
    // O GTIN de preenchimento já é erro de GTIN inválido, não de repetido.
    expect(idsOf(report, "invalidGtin")).toEqual(["NATBRA-20", "NATBRA-21", "NATBRA-22"]);
    expect(duplicate.ids).not.toContain("NATBRA-20");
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
    // A ajuda do Google não tem mínimo de título (só de 1 a 150): título curto é só oportunidade.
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

const ruleOf = (report: MerchantFeedReport, key: FeedRuleKey) =>
  report.rules.find((r) => r.key === key)!;

test.describe("Feed do Merchant Center: oportunidades da Prioritization list do Google", () => {
  test("limites e benchmarks como na lista do Google; severidade de oportunidade", () => {
    const opportunities = FEED_RULES.filter((r) => r.severity === "opportunity");
    expect(opportunities.map((r) => [r.key, r.metric, r.benchmark])).toEqual([
      ["descriptionLength", "% items with description length >= 500", 80],
      ["titleLength", "% items with title length >= 30", 97],
      ["imageQuality", "% items with image quality >= 1500x1500", 55],
    ]);
    for (const rule of opportunities) {
      expect(rule.description).toMatch(/^Oportunidade do Google/);
      expect(rule.description).toContain("Prioritization list do Google (snapshot 20261029)");
    }
  });

  test("descrição conta só o texto, sem as tags HTML; os mais perto do mínimo primeiro", () => {
    expect(plainText("<p><strong>•</strong> textura&nbsp;leve</p>\n<p>dura 24h &amp; hidrata</p>")).toBe(
      "• textura leve dura 24h & hidrata",
    );
    const report = analyze(
      item({ id: "NATBRA-1", description: "<p>curta</p>" }),
      // 499 letras com bastante HTML: o arquivo passa de 500, o texto não.
      item({ id: "NATBRA-2", description: `<p><strong>${"a".repeat(499)}</strong></p><br />` }),
      item({ id: "NATBRA-3", description: `<p>${"a".repeat(500)}</p>` }),
    );
    const rule = ruleOf(report, "descriptionLength");
    expect(rule.severity).toBe("opportunity");
    expect(rule.ids).toEqual(["NATBRA-2", "NATBRA-1"]);
    expect(rule.details).toEqual({
      "NATBRA-2": "499 caracteres",
      "NATBRA-1": "5 caracteres",
    });
  });

  test("título abaixo de 30; acentos contam como um caractere; item abaixo ganha resumo", () => {
    const report = analyze(
      item({ id: "NATBRA-1", title: "Base Sérum Nude Me Una", availability: "out of stock" }),
      item({ id: "NATBRA-2", title: "Batom Líquido Matte Faces Ver" }), // 29
      item({ id: "NATBRA-3", title: "Batom Líquido Matte Faces Verm" }), // 30
    );
    expect(ruleOf(report, "titleLength").ids).toEqual(["NATBRA-1", "NATBRA-2"]);
    expect(ruleOf(report, "titleLength").details!["NATBRA-1"]).toBe("22 caracteres");
    expect(report.items["NATBRA-1"]).toEqual({ title: "Base Sérum Nude Me Una", inStock: false });
    expect(report.items["NATBRA-3"]).toBeUndefined();
    // Oportunidade não é erro nem alerta.
    expect(brokenRules(report)).toEqual([]);
  });

  test("imagem principal menor que 1500×1500; sem medida não entra; sem medição a regra fica pulada", () => {
    const img = (id: string) => `https://production.na01.natura.com/Produtos/${id}_1.jpg`;
    const sizes = new Map([
      [img("NATBRA-1"), { width: 1200, height: 1200 }],
      [img("NATBRA-2"), { width: 1500, height: 1500 }],
      [img("NATBRA-3"), { width: 2000, height: 1499 }],
      [img("NATBRA-4"), null],
    ]);
    const items = ["NATBRA-1", "NATBRA-2", "NATBRA-3", "NATBRA-4"].map((id) => item({ id }));
    const rule = ruleOf(analyzeFeed(feed(...items), META, sizes), "imageQuality");
    expect(rule.ids).toEqual(["NATBRA-1", "NATBRA-3"]);
    expect(rule.details).toEqual({ "NATBRA-1": "1200×1200", "NATBRA-3": "2000×1499" });
    expect(rule.evaluated).toBe(3);
    expect(rule.skipped).toBeUndefined();

    const notMeasured = ruleOf(analyze(item()), "imageQuality");
    expect(notMeasured).toMatchObject({ ids: [], skipped: true });
  });
});

test.describe("Feed do Merchant Center: tamanho da imagem pelo cabeçalho", () => {
  test("JPEG (com segmento APP antes do SOF), PNG, WebP, GIF e formato desconhecido", () => {
    const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0x00, 0x10]), Buffer.alloc(14)]);
    const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, 0x04, 0xb0, 0x05, 0xdc, 0x03]);
    expect(imageDimensions(Buffer.concat([Buffer.from([0xff, 0xd8]), app1, sof]))).toEqual({
      width: 1500,
      height: 1200,
    });

    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(1600, 16);
    png.writeUInt32BE(900, 20);
    expect(imageDimensions(png)).toEqual({ width: 1600, height: 900 });

    const webp = Buffer.alloc(30);
    webp.write("RIFF", 0, "latin1");
    webp.write("WEBP", 8, "latin1");
    webp.write("VP8X", 12, "latin1");
    webp.writeUIntLE(1499, 24, 3);
    webp.writeUIntLE(1999, 27, 3);
    expect(imageDimensions(webp)).toEqual({ width: 1500, height: 2000 });

    const gif = Buffer.alloc(10);
    gif.write("GIF89a", 0, "latin1");
    gif.writeUInt16LE(300, 6);
    gif.writeUInt16LE(200, 8);
    expect(imageDimensions(gif)).toEqual({ width: 300, height: 200 });

    expect(imageDimensions(Buffer.from("<html>not an image</html>"))).toBeNull();
    // JPEG cortado antes do SOF (EXIF grande): sem medida, o monitor baixa o arquivo inteiro.
    expect(imageDimensions(Buffer.concat([Buffer.from([0xff, 0xd8]), app1]))).toBeNull();
  });
});
