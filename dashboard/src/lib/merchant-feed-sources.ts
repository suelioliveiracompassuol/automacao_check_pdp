/**
 * Como o googleMerchantCenter.xml é montado, em linguagem para quem não é técnico (PM, time de
 * catálogo). Escrito a partir do job do SFCC que gera o arquivo
 * (ncf-natura-commerce-be: cartridges/app_custom_feed/cartridge/scripts/jobs/googleMerchantCenter.js,
 * revisado em 07/12/2026). Se o job mudar, atualize este texto. O mesmo job gera o arquivo de
 * cada site (Natura BR e Avon BR têm as mesmas tags, categoria e condição); o que muda por
 * operação são os exemplos (FEED_OPERATION_EXAMPLES) e a marca, lida da própria análise.
 */

import type { MerchantFeedReport } from './types';

export interface FeedFieldSource {
  /** Tag(s) do feed, ex.: "g:price · g:sale_price". */
  tags: string;
  /** De onde o valor vem, em linguagem simples. */
  source: string;
  /**
   * Nome técnico no SFCC (atributo do produto, preferência do site ou valor fixo no código),
   * para o time achar o campo no Business Manager.
   */
  sfcc: string[];
  /** O que isso causa no feed (opcional). */
  note?: string;
}

export const FEED_PRODUCT_SELECTION: string[] = [
  'Uma rotina automática do SFCC (a plataforma da loja) gera o arquivo a partir do catálogo do site.',
  'Entram todos os produtos que estão no ar e aparecem na busca do site (online e searchable no SFCC). Cada código aparece uma única vez.',
  'Produto com variações (ex.: um batom com várias cores) entra como produto "pai" e também com cada variação como item separado.',
];

/** Exemplos reais de cada operação (conferidos no catálogo e no feed de 08/12/2026). */
interface FeedOperationExamples {
  id: string;
  parent: string;
  lines: string;
}

export const FEED_OPERATION_EXAMPLES: Record<string, FeedOperationExamples> = {
  'natura-BR': {
    id: 'NATBRA-273743',
    parent: 'Produtos "pai" têm PAI no código (ex.: NATBRA-PAI243260).',
    lines: 'Tododia, Una, Ekos…',
  },
  'avon-BR': {
    id: 'AVNBRA-271285',
    parent: 'Produtos "pai" têm um código curto, sem PAI (ex.: AVNBRA-175).',
    lines: 'Disney, Color Trend, Power Stay…',
  },
};

/** Marca: um valor só para o site inteiro; o texto diz o que o arquivo desta operação manda. */
function brandNote(report: MerchantFeedReport): string {
  const brand = report.fields.find((f) => f.tag === 'brand');
  if (!brand || brand.filled === 0 || !brand.topValue) {
    return 'Vai vazio no arquivo; pode estar sendo preenchido no Google Merchant Center.';
  }
  const { value, count } = brand.topValue;
  // "Em todos" só quando é mesmo um valor só, em todos os itens.
  if (brand.empty === 0 && brand.distinctValues === 1) {
    return `Vai "${value}" em todos os itens.`;
  }
  const total = brand.filled + brand.empty;
  return `O valor mais comum é "${value}" (${count.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')} itens).`;
}

/** Campo a campo, com os exemplos e a marca da operação do relatório. */
export function feedFieldSources(report: MerchantFeedReport): FeedFieldSource[] {
  const examples = FEED_OPERATION_EXAMPLES[report.operation];
  return FEED_FIELD_SOURCES.map((field) => {
    switch (field.tags) {
      case 'g:id':
        return {
          ...field,
          source: examples
            ? `Código do produto no site (ex.: ${examples.id}).`
            : 'Código do produto no site.',
          note: examples?.parent,
        };
      case 'g:custom_label_0':
        return {
          ...field,
          source: examples ? `Linha do produto (${examples.lines}).` : 'Linha do produto.',
        };
      case 'g:brand':
        return { ...field, note: brandNote(report) };
      default:
        return field;
    }
  });
}

/** Texto comum a todas as operações; use {@link feedFieldSources} para mostrar. */
const FEED_FIELD_SOURCES: FeedFieldSource[] = [
  {
    tags: 'g:id',
    sfcc: ['product.ID'],
    source: 'Código do produto no site.',
  },
  {
    tags: 'g:title',
    sfcc: ['custom.natg_friendlyName'],
    source:
      'Nome amigável cadastrado no produto: uma versão resumida do nome completo do cadastro.',
    note: 'Por isso alguns títulos são curtos. As variações têm o mesmo nome do pai (o que muda é a cor), o que é esperado.',
  },
  {
    tags: 'g:description',
    sfcc: ['longDescription'],
    source:
      'Descrição longa do produto, como está no cadastro, com a formatação (negrito, listas).',
    note: 'A formatação vai junto como código HTML, que o Merchant Center remove. Produto sem descrição longa sai com a descrição vazia.',
  },
  {
    tags: 'g:link',
    sfcc: ['natg_storefrontURL (preferência do site)', 'product.name', 'product.ID'],
    source: 'Endereço da loja + nome do produto + código.',
    note: 'O nome no link só perde acentos e espaços (parênteses e vírgulas ficam), então pode ser diferente do endereço da página no site. Os dois abrem o mesmo produto.',
  },
  {
    tags: 'g:condition',
    sfcc: ['fixo no código: new'],
    source: 'Sempre "novo".',
  },
  {
    tags: 'g:image_link',
    sfcc: ['imagens do tipo medium (1ª)'],
    source: 'Primeira foto do produto.',
  },
  {
    tags: 'g:additional_image_link',
    sfcc: ['imagens do tipo medium (2ª)'],
    source: 'Somente a segunda foto do produto.',
    note: 'Mesmo que o produto tenha mais fotos, o arquivo envia no máximo uma foto adicional.',
  },
  {
    tags: 'g:availability',
    sfcc: ['availabilityModel.orderable'],
    source: '"Em estoque" quando o produto pode ser comprado no site; senão, "fora de estoque".',
  },
  {
    tags: 'g:price · g:sale_price',
    sfcc: [
      'preço de lista e de venda (price book)',
      'priceModel.maxPrice / minPrice (faixa de preço)',
    ],
    source:
      'Preço "de" e preço "por" do produto. O preço promocional só vai quando é diferente do preço normal.',
    note: 'No produto "pai" cujas variações têm preços diferentes, vai o maior preço como normal e o menor como promocional, mesmo sem promoção de verdade.',
  },
  {
    tags: 'g:gtin',
    sfcc: ['custom.natg_gtin'],
    source: 'Código de barras (EAN) cadastrado no produto.',
    note: 'Só vai preenchido quando o código de barras está cadastrado.',
  },
  {
    tags: 'g:custom_label_0',
    sfcc: ['product.brand'],
    source: 'Linha do produto.',
    note: 'Usado para organizar as campanhas.',
  },
  {
    tags: 'g:brand',
    sfcc: ['natg_customFeedBrandName (preferência do site)'],
    source: 'Um único valor configurado para o site inteiro, igual em todos os itens.',
  },
  {
    tags: 'g:google_product_category',
    sfcc: ['fixo no código: 473'],
    source: 'Sempre o mesmo código (473), para todos os produtos.',
    note: 'Batom, sabonete, kit e nécessaire ficam na mesma categoria do Google.',
  },
];

const GOOGLE_HELP = 'https://support.google.com/merchants/answer';

/** Especificação oficial do Google (Ajuda do Merchant Center, em português). */
export const GOOGLE_SPEC_URL = `${GOOGLE_HELP}/7052112?hl=pt-BR`;

/** Página da Ajuda do Merchant Center de cada campo que o feed envia (links conferidos em 07/12/2026). */
export const GOOGLE_FIELD_DOCS: { tag: string; label: string; url: string }[] = [
  { tag: 'g:id', label: 'ID', url: `${GOOGLE_HELP}/6324405?hl=pt-BR` },
  { tag: 'g:title', label: 'Título', url: `${GOOGLE_HELP}/6324415?hl=pt-BR` },
  { tag: 'g:description', label: 'Descrição', url: `${GOOGLE_HELP}/6324468?hl=pt-BR` },
  { tag: 'g:link', label: 'Link', url: `${GOOGLE_HELP}/6324416?hl=pt-BR` },
  { tag: 'g:condition', label: 'Estado', url: `${GOOGLE_HELP}/6324469?hl=pt-BR` },
  { tag: 'g:image_link', label: 'Link da imagem', url: `${GOOGLE_HELP}/6324350?hl=pt-BR` },
  {
    tag: 'g:additional_image_link',
    label: 'Link da imagem adicional',
    url: `${GOOGLE_HELP}/6324370?hl=pt-BR`,
  },
  { tag: 'g:availability', label: 'Disponibilidade', url: `${GOOGLE_HELP}/6324448?hl=pt-BR` },
  { tag: 'g:price', label: 'Preço', url: `${GOOGLE_HELP}/6324371?hl=pt-BR` },
  { tag: 'g:sale_price', label: 'Preço promocional', url: `${GOOGLE_HELP}/6324471?hl=pt-BR` },
  { tag: 'g:gtin', label: 'GTIN', url: `${GOOGLE_HELP}/6324461?hl=pt-BR` },
  {
    tag: 'g:custom_label_0',
    label: 'Rótulo personalizado',
    url: `${GOOGLE_HELP}/6324473?hl=pt-BR`,
  },
  { tag: 'g:brand', label: 'Marca', url: `${GOOGLE_HELP}/6324351?hl=pt-BR` },
  {
    tag: 'g:google_product_category',
    label: 'Categoria Google do produto',
    url: `${GOOGLE_HELP}/6324436?hl=pt-BR`,
  },
];
