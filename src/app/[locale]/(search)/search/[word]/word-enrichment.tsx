import { ArrowRight, BookOpen, CheckCircle2, Compass, Layers } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Link } from "@/src/i18n/routing";
import { buildWordInflectionSummary } from "@/src/lib/word-inflections";
import type { WordUsageGuideContext } from "@/src/server/usage-guides";
import type { WordSearchResult } from "@/types";

type WordEntryData = WordSearchResult["word_data"];

export default async function WordEnrichment({
  wordData,
  locale,
  usageContext,
}: {
  wordData: WordEntryData;
  locale: "en" | "tr";
  usageContext?: WordUsageGuideContext;
}) {
  const t = await getTranslations({ locale, namespace: "WordCard" });
  const partsOfSpeech = (wordData.meanings ?? []).map((meaning) => meaning.part_of_speech);
  const inflections = buildWordInflectionSummary(wordData.word_name, partsOfSpeech);
  const misspellings = usageContext?.misspellings ?? [];
  const galatiMeshur = usageContext?.galatiMeshur ?? null;
  const conceptPages = usageContext?.conceptPages ?? [];

  if (misspellings.length === 0 && !galatiMeshur && !inflections && conceptPages.length === 0) {
    return null;
  }

  return (
    <div className="mt-6 grid gap-4">
      {misspellings.length > 0 ? (
        <aside
          aria-labelledby="word-spelling-note"
          className="rounded-md border border-border bg-background/40 p-5 sm:p-6"
        >
          <div className="flex items-center gap-2 text-primary">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h2 id="word-spelling-note" className="text-sm font-semibold uppercase tracking-wide">
              {t("SpellingWarningTitle")}
            </h2>
          </div>
          <p className="mt-2 max-w-prose text-sm leading-6 text-foreground/90">
            {t("SpellingWarningBody", {
              wrong: misspellings.map((item) => `“${item}”`).join(", "),
              correct: `“${wordData.word_name}”`,
            })}
          </p>
          <Link
            href="/sik-yapilan-yanlislar"
            className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            <span>{t("SpellingGuideLink")}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </aside>
      ) : null}

      {galatiMeshur ? (
        <aside
          aria-labelledby="word-galati-meshur-note"
          className="rounded-md border border-border bg-background/40 p-5 sm:p-6"
        >
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h2 id="word-galati-meshur-note" className="text-sm font-semibold uppercase tracking-wide">
              {t("GalatiMeshurNoteTitle")}
            </h2>
          </div>
          {galatiMeshur.correctUsage?.trim() ? (
            <p className="mt-2 text-sm font-medium text-foreground">
              {t("GalatiMeshurCorrectUsage", { correctUsage: galatiMeshur.correctUsage.trim() })}
            </p>
          ) : null}
          <p lang="tr" className="mt-2 max-w-prose text-sm leading-6 text-muted-foreground">
            {galatiMeshur.explanation}
          </p>
          <Link
            href={{ pathname: "/galati-meshur/[id]", params: { id: String(galatiMeshur.id) } }}
            className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            <span>{t("GalatiMeshurReadMore")}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </aside>
      ) : null}

      {inflections ? (
        <section
          aria-labelledby="word-inflections-title"
          className="rounded-md border border-border bg-background/40 p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 id="word-inflections-title" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {t("InflectionsTitle")}
              </h2>
            </div>
            <span className="rounded-md border border-border/70 bg-background/60 px-2.5 py-1 font-mono text-xs text-muted-foreground">
              {t("InflectionsSyllables", { count: inflections.syllableCount })}
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {inflections.items.map(({ labelKey, form }) => (
              <div
                key={labelKey}
                className="rounded-md border border-border/70 bg-background/50 px-3 py-2.5"
              >
                <dt className="text-xs text-muted-foreground">{t(labelKey)}</dt>
                <dd lang="tr" className="mt-1 font-medium text-foreground">
                  {form}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-4">
            <Link
              href="/word-builder"
              className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              <span>{t("InflectionsOpenBuilder")}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      ) : null}

      {conceptPages.length > 0 ? (
        <aside
          aria-labelledby="word-concepts-title"
          className="rounded-md border border-border bg-background/40 p-5 sm:p-6"
        >
          <div className="flex items-center gap-2 text-primary">
            <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h2 id="word-concepts-title" className="text-sm font-semibold uppercase tracking-wide">
              {t("ConceptGuidesTitle")}
            </h2>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("ConceptGuidesBody")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {conceptPages.map((concept) => (
              <Link
                key={concept.slug}
                href={{ pathname: "/concepts/[slug]", params: { slug: concept.slug } }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border/80 bg-background/60 px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
              >
                <span>{locale === "en" && concept.titleEn ? concept.titleEn : concept.titleTr}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </aside>
      ) : null}
    </div>
  );
}
