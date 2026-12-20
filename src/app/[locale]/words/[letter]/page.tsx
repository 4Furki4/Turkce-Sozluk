import { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/src/i18n/routing";
import { getWordsLetterCanonicalPath, getWordsLetterCanonicalUrl } from "@/src/lib/seo-utils";
import {
  getPopularWordsByLetter,
  getWordsByLetterPage,
  getWordsCountByLetter,
  SeoWordSummary,
  TURKISH_ALPHABET,
  WORDS_BY_LETTER_PAGE_SIZE,
} from "@/src/lib/seo-word-index";
import { getValidLetterOrNotFound } from "./letter-utils";

type SearchParams = { page?: string | string[] | undefined };

type Props = {
  params: Promise<{ locale: string; letter: string }>;
  searchParams?: Promise<SearchParams>;
};

export const revalidate = 86400;

function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d+$/.test(raw)) return 1;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

async function safeSeoRead<T>(read: Promise<T>, fallback: T): Promise<T> {
  try {
    return await read;
  } catch (error) {
    console.error("[WordsLetterPage] SEO index data unavailable", error);
    return fallback;
  }
}

function WordDirectoryList({ words }: { words: SeoWordSummary[] }) {
  return (
    <ul className="columns-1 gap-8 sm:columns-2 lg:columns-3">
      {words.map((word) => (
        <li key={word.id} className="mb-4 break-inside-avoid border-b border-border/60 pb-3">
          <Link
            className="font-medium text-foreground hover:text-primary hover:underline"
            href={{ pathname: "/search/[word]", params: { word: word.name } }}
            prefetch={false}
          >
            {word.name}
          </Link>
          {word.firstMeaning ? (
            <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground">
              {word.firstMeaning}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function getLetterPageHref(locale: "en" | "tr", letter: string, page: number): string {
  const basePath = getWordsLetterCanonicalPath(letter, locale);
  return page <= 1 ? basePath : `${basePath}?page=${page}`;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, letter } = await params;
  const resolvedLocale = locale === "en" ? "en" : "tr";
  const validLetter = getValidLetterOrNotFound(letter);
  const displayLetter = validLetter.toLocaleUpperCase("tr-TR");
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const requestedPage = parsePageParam(resolvedSearchParams.page);
  const t = await getTranslations({ locale: resolvedLocale, namespace: "WordsHub" });

  const baseCanonical = getWordsLetterCanonicalUrl(validLetter, resolvedLocale);
  const isPaginated = requestedPage > 1;
  const title = isPaginated
    ? t("letterPageMetaTitle", { letter: displayLetter, page: requestedPage })
    : t("letterMetaTitle", { letter: displayLetter });

  return {
    title,
    description: t("letterMetaDescription", { letter: displayLetter }),
    alternates: {
      canonical: isPaginated ? `${baseCanonical}?page=${requestedPage}` : baseCanonical,
    },
    robots: {
      index: resolvedLocale === "tr" && !isPaginated,
      follow: true,
    },
    openGraph: {
      title,
      description: t("letterMetaDescription", { letter: displayLetter }),
      type: "website",
      locale: resolvedLocale === "en" ? "en_US" : "tr_TR",
    },
  };
}

export default async function WordsLetterPage({ params, searchParams }: Props) {
  const { locale, letter } = await params;
  const resolvedLocale = locale === "en" ? "en" : "tr";
  const validLetter = getValidLetterOrNotFound(letter);
  const displayLetter = validLetter.toLocaleUpperCase("tr-TR");
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const requestedPage = parsePageParam(resolvedSearchParams.page);
  setRequestLocale(resolvedLocale);

  const t = await getTranslations({ locale: resolvedLocale, namespace: "WordsHub" });
  const totalCount = await safeSeoRead(getWordsCountByLetter(validLetter), 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / WORDS_BY_LETTER_PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const [popularWords, words] = await Promise.all([
    currentPage === 1 ? safeSeoRead(getPopularWordsByLetter(validLetter, 36), []) : Promise.resolve([]),
    safeSeoRead(getWordsByLetterPage(validLetter, currentPage, WORDS_BY_LETTER_PAGE_SIZE), []),
  ]);

  const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1)
    .slice(Math.max(0, currentPage - 4), currentPage + 3);

  return (
    <div className="w-full bg-background/40 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto grid max-w-7xl gap-10">
        <header className="border-b border-border/70 pb-8">
          <Link className="text-sm text-primary hover:underline" href="/words">
            {t("backToIndex")}
          </Link>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal text-foreground sm:text-4xl">
            {t("letterTitle", { letter: displayLetter })}
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-muted-foreground">
            {t("letterDescription", { letter: displayLetter, count: totalCount })}
          </p>
        </header>

        <nav aria-label={t("alphabetTitle")} className="flex flex-wrap gap-2">
          {TURKISH_ALPHABET.map((alphabetLetter) => (
            <Link
              key={alphabetLetter}
              href={{ pathname: "/words/[letter]", params: { letter: alphabetLetter } }}
              aria-current={alphabetLetter === validLetter ? "page" : undefined}
              className={`flex h-10 min-w-10 items-center justify-center rounded-md border px-3 text-sm font-semibold transition-colors ${
                alphabetLetter === validLetter
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background/40 text-foreground hover:border-primary hover:text-primary"
              }`}
            >
              {alphabetLetter.toLocaleUpperCase("tr-TR")}
            </Link>
          ))}
        </nav>

        {popularWords.length > 0 ? (
          <section aria-labelledby="letter-popular-title" className="grid gap-4">
            <div>
              <h2 id="letter-popular-title" className="text-xl font-semibold text-foreground">
                {t("letterPopularTitle", { letter: displayLetter })}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("letterPopularDescription")}
              </p>
            </div>
            <WordDirectoryList words={popularWords} />
          </section>
        ) : null}

        <section aria-labelledby="letter-all-title" className="grid gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 id="letter-all-title" className="text-xl font-semibold text-foreground">
                {t("letterAllTitle", { letter: displayLetter })}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("letterAllDescription", { count: totalCount })}
              </p>
            </div>
            {totalPages > 1 ? (
              <p className="text-sm font-medium text-muted-foreground tabular-nums">
                {t("pageOf", { page: currentPage, totalPages })}
              </p>
            ) : null}
          </div>
          {words.length > 0 ? (
            <WordDirectoryList words={words} />
          ) : (
            <p className="rounded-md border border-border bg-background/40 p-4 text-sm text-muted-foreground">
              {t("noWordsForLetter")}
            </p>
          )}

          {totalPages > 1 ? (
            <nav
              aria-label={t("paginationLabel")}
              className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-border/70 pt-6"
            >
              {currentPage > 1 ? (
                <a
                  href={getLetterPageHref(resolvedLocale, validLetter, currentPage - 1)}
                  rel="prev"
                  className="inline-flex min-h-11 items-center rounded-md border border-border bg-background/40 px-4 text-sm font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  {t("previousPage")}
                </a>
              ) : null}

              {pageNumbers.map((targetPage) => (
                <a
                  key={targetPage}
                  href={getLetterPageHref(resolvedLocale, validLetter, targetPage)}
                  aria-current={targetPage === currentPage ? "page" : undefined}
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border px-3 text-sm font-medium tabular-nums transition-colors ${
                    targetPage === currentPage
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background/40 text-foreground hover:border-primary hover:text-primary"
                  }`}
                >
                  {targetPage}
                </a>
              ))}

              {currentPage < totalPages ? (
                <a
                  href={getLetterPageHref(resolvedLocale, validLetter, currentPage + 1)}
                  rel="next"
                  className="inline-flex min-h-11 items-center rounded-md border border-border bg-background/40 px-4 text-sm font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  {t("nextPage")}
                </a>
              ) : null}
            </nav>
          ) : null}
        </section>
      </div>
    </div>
  );
}
