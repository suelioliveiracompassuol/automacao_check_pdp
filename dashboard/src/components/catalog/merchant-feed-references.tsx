import { BookOpen, ExternalLink } from 'lucide-react';
import { GOOGLE_FIELD_DOCS, GOOGLE_SPEC_URL } from '@/lib/merchant-feed-sources';

/** Rodapé com a documentação oficial do Google para cada campo que o feed envia. */
export function MerchantFeedReferences() {
  return (
    <footer
      aria-labelledby="feed-references-title"
      className="rounded-lg border border-neutral-75 bg-surface p-4 text-xs text-medium-emphasis shadow-tiny"
    >
      <h2
        id="feed-references-title"
        className="flex items-center gap-2 text-sm font-semibold text-high-emphasis"
      >
        <BookOpen className="h-4 w-4 text-primary-dark" aria-hidden="true" />
        Referências: regras do Google Merchant Center
      </h2>
      <p className="mt-2">
        <a
          href={GOOGLE_SPEC_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-medium text-primary-dark hover:underline"
        >
          Especificação dos dados do produto
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>{' '}
        (página geral, com todos os campos e o que é obrigatório).
      </p>
      <p className="mt-3 font-medium text-high-emphasis">Por campo enviado no arquivo:</p>
      <ul className="mt-1 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {GOOGLE_FIELD_DOCS.map((doc) => (
          <li key={doc.tag}>
            <a
              href={doc.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-primary-dark hover:underline"
            >
              <span className="font-mono">{doc.tag}</span>
              <span>· {doc.label}</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}
