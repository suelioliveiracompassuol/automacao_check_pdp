import { ChevronDown } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { FEED_FIELD_SOURCES, FEED_PRODUCT_SELECTION } from '@/lib/merchant-feed-sources';

/** Explicação, para não técnicos, de como o SFCC preenche cada campo do arquivo. */
export function MerchantFeedSources() {
  return (
    <section aria-labelledby="feed-sources-title">
      <Card>
        <details open className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
            <h2 id="feed-sources-title" className="text-lg font-bold text-highlight">
              Como o arquivo é montado
            </h2>
            <ChevronDown
              className="h-5 w-5 text-medium-emphasis transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>

          <div className="mt-4 space-y-5 text-sm">
            <ul className="list-disc space-y-1 pl-5 text-high-emphasis">
              {FEED_PRODUCT_SELECTION.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-low-emphasis uppercase">
                  <tr>
                    <th scope="col" className="w-52 py-2 pr-3">
                      Campo
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      De onde vem
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Campo técnico (SFCC)
                    </th>
                    <th scope="col" className="py-2">
                      O que observar
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {FEED_FIELD_SOURCES.map((field) => (
                    <tr key={field.tags} className="border-t border-neutral-75 align-top">
                      <td className="py-2 pr-3 font-mono text-xs font-semibold text-high-emphasis">
                        {field.tags}
                      </td>
                      <td className="py-2 pr-3 text-high-emphasis">{field.source}</td>
                      <td className="py-2 pr-3">
                        <ul className="space-y-0.5">
                          {field.sfcc.map((name) => (
                            <li key={name} className="font-mono text-xs text-medium-emphasis">
                              {name}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="py-2 text-medium-emphasis">{field.note ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </Card>
    </section>
  );
}
