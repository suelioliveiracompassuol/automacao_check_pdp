import { Card } from '@/components/ui/card';
import type {
  CatalogProfileCoverage,
  ProfileFieldCoverage,
  ProfileQuestionCoverage,
} from '@/lib/types';
import { cn } from '@/lib/utils';

export const coveragePct = (count: number, total: number) =>
  total > 0
    ? `${((count / total) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
    : '0%';

/** Mantém a ordem em que os blocos aparecem no formulário (Cabelos, Maquiagem, Rosto). */
export function groupByBlock(questions: ProfileQuestionCoverage[]) {
  const blocks = new Map<string, ProfileQuestionCoverage[]>();
  for (const q of questions) {
    blocks.set(q.block, [...(blocks.get(q.block) ?? []), q]);
  }
  return [...blocks];
}

const fieldId = (q: ProfileQuestionCoverage, f: ProfileFieldCoverage) =>
  `profile-${q.key}-${f.column.replace(/\W+/g, '-')}`;

function FillBar({ filled, total }: { filled: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-alert-light" aria-hidden="true">
        <div
          className="h-full rounded-full bg-success"
          style={{ width: `${total > 0 ? (filled / total) * 100 : 0}%` }}
        />
      </div>
      <span className="w-12 text-right text-xs tabular-nums">{coveragePct(filled, total)}</span>
    </div>
  );
}

/** Uma linha por pergunta × campo sugerido: o quadro geral do que o cadastro tem. */
function SummaryTable({ coverage }: { coverage: CatalogProfileCoverage }) {
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm" aria-label="Perguntas e campos sugeridos">
          <thead className="text-xs text-low-emphasis uppercase">
            <tr>
              <th scope="col" className="py-2 pr-3">
                Bloco
              </th>
              <th scope="col" className="py-2 pr-3">
                Pergunta
              </th>
              <th scope="col" className="py-2 pr-3">
                Campo sugerido
              </th>
              <th scope="col" className="py-2 pr-3">
                Produtos considerados
              </th>
              <th scope="col" className="py-2 pr-3 text-right">
                Preenchidos
              </th>
              <th scope="col" className="py-2 pr-3 text-right">
                Vazios
              </th>
              <th scope="col" className="w-40 py-2">
                % preenchido
              </th>
            </tr>
          </thead>
          <tbody>
            {coverage.questions.flatMap((q) =>
              q.fields.map((f, i) => (
                <tr key={fieldId(q, f)} className="border-t border-neutral-75 align-top">
                  <td className="py-2 pr-3 text-medium-emphasis">{i === 0 ? q.block : ''}</td>
                  <td className="py-2 pr-3 font-semibold text-high-emphasis">
                    {i === 0 ? q.label : ''}
                  </td>
                  <td className="py-2 pr-3">
                    <a
                      href={`#${fieldId(q, f)}`}
                      className="font-mono text-xs text-primary-dark hover:underline"
                    >
                      {f.column}
                    </a>
                  </td>
                  <td className="py-2 pr-3 text-xs text-medium-emphasis">
                    {q.universeLabel} ({q.universe.toLocaleString('pt-BR')})
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {f.filled.toLocaleString('pt-BR')}
                  </td>
                  <td
                    className={cn(
                      'py-2 pr-3 text-right tabular-nums',
                      f.empty > 0 && 'font-semibold text-alert-dark',
                    )}
                  >
                    {f.empty.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-2">
                    <FillBar filled={f.filled} total={q.universe} />
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function FieldValues({ q, f }: { q: ProfileQuestionCoverage; f: ProfileFieldCoverage }) {
  return (
    <section id={fieldId(q, f)} aria-label={`${q.label}: ${f.column}`} className="space-y-2">
      <p className="text-xs text-medium-emphasis">
        Campo sugerido:{' '}
        <span className="font-mono font-semibold text-high-emphasis">{f.column}</span> ·{' '}
        {f.filled.toLocaleString('pt-BR')} preenchido(s), {f.empty.toLocaleString('pt-BR')} vazio(s)
      </p>
      <div className="max-h-72 overflow-auto rounded-lg border border-neutral-75">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-surface text-low-emphasis uppercase">
            <tr>
              <th scope="col" className="px-3 py-1.5">
                Valor no cadastro
              </th>
              <th scope="col" className="px-3 py-1.5 text-right">
                Produtos
              </th>
              <th scope="col" className="px-3 py-1.5 text-right">
                %
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-alert-lightest font-semibold text-alert-dark">
              <td className="px-3 py-1.5">(vazio)</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{f.empty}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">
                {coveragePct(f.empty, q.universe)}
              </td>
            </tr>
            {f.values.map((v) => (
              <tr key={v.value} className="border-t border-neutral-75">
                <td className="px-3 py-1.5 text-high-emphasis">{v.value}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{v.count}</td>
                <td className="px-3 py-1.5 text-right text-medium-emphasis tabular-nums">
                  {coveragePct(v.count, q.universe)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * O mesmo campo nos mesmos produtos (Hair Type em "tipo de cabelo" e em "química") tem a mesma
 * tabela: ela aparece só na primeira pergunta e as outras apontam para lá. Só conta como a mesma
 * quando a tabela é idêntica (campo, produtos considerados e valores), não pelo nome do recorte.
 */
export function firstShownIn(questions: ProfileQuestionCoverage[]) {
  const keyOf = (q: ProfileQuestionCoverage, f: ProfileFieldCoverage) =>
    JSON.stringify([f.column, q.universe, f.filled, f.empty, f.values]);
  const first = new Map<string, ProfileQuestionCoverage>();
  for (const q of questions) {
    for (const f of q.fields) {
      const key = keyOf(q, f);
      if (!first.has(key)) {
        first.set(key, q);
      }
    }
  }
  return (q: ProfileQuestionCoverage, f: ProfileFieldCoverage) => first.get(keyOf(q, f)) ?? q;
}

function SameFieldAs({ f, owner }: { f: ProfileFieldCoverage; owner: ProfileQuestionCoverage }) {
  return (
    <p className="text-xs text-medium-emphasis">
      Campo sugerido: <span className="font-mono font-semibold text-high-emphasis">{f.column}</span>{' '}
      · {f.filled.toLocaleString('pt-BR')} preenchido(s), {f.empty.toLocaleString('pt-BR')} vazio(s)
      ·{' '}
      <a href={`#${fieldId(owner, f)}`} className="text-primary-dark hover:underline">
        valores em “{owner.label}”
      </a>
    </p>
  );
}

function QuestionCard({
  q,
  ownerOf,
}: {
  q: ProfileQuestionCoverage;
  ownerOf: (q: ProfileQuestionCoverage, f: ProfileFieldCoverage) => ProfileQuestionCoverage;
}) {
  const titleId = `profile-${q.key}`;
  return (
    <Card>
      <article aria-labelledby={titleId} className="space-y-4">
        <header>
          <h3 id={titleId} className="text-base font-bold text-highlight">
            {q.label}
          </h3>
          <p className="text-sm text-medium-emphasis italic">“{q.question}”</p>
          <p className="mt-1 text-xs text-low-emphasis">
            Respostas: {q.answers.join(' · ')} · produtos considerados: {q.universeLabel} (
            {q.universe.toLocaleString('pt-BR')} disponíveis)
          </p>
        </header>
        {q.fields.map((f) => {
          const owner = ownerOf(q, f);
          return owner === q ? (
            <FieldValues key={f.column} q={q} f={f} />
          ) : (
            <SameFieldAs key={f.column} f={f} owner={owner} />
          );
        })}
      </article>
    </Card>
  );
}

/**
 * Cada pergunta de perfil do cliente com o campo do cadastro sugerido para combinar a resposta
 * com um produto: quais valores o campo tem e quantos produtos da categoria o deixam vazio.
 */
export function ProfileCoveragePanel({ coverage }: { coverage: CatalogProfileCoverage }) {
  const ownerOf = firstShownIn(coverage.questions);
  return (
    <div className="space-y-8">
      <SummaryTable coverage={coverage} />
      {groupByBlock(coverage.questions).map(([block, questions]) => (
        <section key={block} aria-labelledby={`profile-block-${block}`} className="space-y-3">
          <h2 id={`profile-block-${block}`} className="text-lg font-bold text-highlight">
            {block}
          </h2>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {questions.map((q) => (
              <QuestionCard key={q.key} q={q} ownerOf={ownerOf} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
