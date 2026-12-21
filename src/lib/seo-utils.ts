import { pathnames } from "@/src/i18n/pathnames";

export type SeoLocale = "en" | "tr";

type RouteKey = keyof typeof pathnames;
type PathParams = Record<string, string>;

export const INDEXABLE_STATIC_ROUTE_KEYS = [
    "/",
    "/word-list",
    "/announcements",
    "/feedback",
    "/terms-of-service",
    "/privacy-policy",
    "/sik-yapilan-yanlislar",
    "/galati-meshur",
    "/concepts",
    "/games",
    "/word-builder",
    "/leaderboards",
    "/foreign-term-suggestions",
] as const satisfies readonly RouteKey[];

export function getBaseUrl(): string {
    if (process.env.VERCEL_ENV === "production") {
        return "https://turkce-sozluk.com";
    }

    if (process.env.VERCEL_URL) {
        return `https://${process.env.VERCEL_URL}`;
    }

    if (process.env.NEXT_PUBLIC_APP_URL) {
        return process.env.NEXT_PUBLIC_APP_URL;
    }

    return "http://localhost:3000";
}

export function normalizePathname(pathname: string): string {
    if (!pathname) {
        return "/";
    }

    const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
    if (normalized.length > 1 && normalized.endsWith("/")) {
        return normalized.slice(0, -1);
    }

    return normalized;
}

export function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

export function getAbsoluteUrl(path: string): string {
    return `${getBaseUrl()}${normalizePathname(path)}`;
}

export function getExternalPathTemplate(routeKey: RouteKey, locale: SeoLocale): string {
    const routeValue = pathnames[routeKey];

    if (typeof routeValue === "string") {
        return routeValue;
    }

    return routeValue[locale];
}

export function prefixLocalePath(locale: SeoLocale, externalPath: string): string {
    const normalized = normalizePathname(externalPath);

    if (locale === "tr") {
        return normalized === "/" ? "/tr" : `/tr${normalized}`;
    }

    return normalized === "/" ? "/en" : `/en${normalized}`;
}

export function matchPathTemplate(template: string, pathname: string): PathParams | null {
    const normalizedTemplate = normalizePathname(template);
    const normalizedPathname = normalizePathname(pathname);
    const templateSegments = normalizedTemplate.split("/").filter(Boolean);
    const pathnameSegments = normalizedPathname.split("/").filter(Boolean);

    if (templateSegments.length !== pathnameSegments.length) {
        return null;
    }

    const params: PathParams = {};

    for (let i = 0; i < templateSegments.length; i += 1) {
        const templateSegment = templateSegments[i];
        const pathnameSegment = pathnameSegments[i];

        if (templateSegment.startsWith("[") && templateSegment.endsWith("]")) {
            params[templateSegment.slice(1, -1)] = pathnameSegment;
            continue;
        }

        if (templateSegment !== pathnameSegment) {
            return null;
        }
    }

    return params;
}

export function interpolatePathTemplate(template: string, params: PathParams = {}): string {
    const normalizedTemplate = normalizePathname(template);

    if (normalizedTemplate === "/") {
        return "/";
    }

    const resolved = normalizedTemplate
        .split("/")
        .filter(Boolean)
        .map((segment) => {
            if (segment.startsWith("[") && segment.endsWith("]")) {
                const key = segment.slice(1, -1);
                return params[key] ?? segment;
            }

            return segment;
        })
        .join("/");

    return `/${resolved}`;
}

export function getWordCanonicalPath(wordName: string, locale: SeoLocale): string {
    const encodedWord = encodeURIComponent(wordName);
    return locale === "en"
        ? `/en/search/${encodedWord}`
        : `/tr/arama/${encodedWord}`;
}

export function getWordCanonicalUrl(wordName: string, locale: SeoLocale): string {
    return getAbsoluteUrl(getWordCanonicalPath(wordName, locale));
}

export function getWordsHubCanonicalPath(locale: SeoLocale): string {
    return locale === "en" ? "/en/words" : "/tr/kelimeler";
}

export function getWordsHubCanonicalUrl(locale: SeoLocale): string {
    return getAbsoluteUrl(getWordsHubCanonicalPath(locale));
}

export function getWordsLetterCanonicalPath(letter: string, locale: SeoLocale): string {
    const encodedLetter = encodeURIComponent(letter);
    return locale === "en"
        ? `/en/words/${encodedLetter}`
        : `/tr/kelimeler/${encodedLetter}`;
}

export function getWordsLetterCanonicalUrl(letter: string, locale: SeoLocale): string {
    return getAbsoluteUrl(getWordsLetterCanonicalPath(letter, locale));
}

export function getGalatiMeshurCanonicalPath(id: number | string, locale: SeoLocale): string {
    const encodedId = encodeURIComponent(String(id));
    return locale === "en"
        ? `/en/galati-meshur/${encodedId}`
        : `/tr/galati-meshur/${encodedId}`;
}

export function getGalatiMeshurCanonicalUrl(id: number | string, locale: SeoLocale): string {
    return getAbsoluteUrl(getGalatiMeshurCanonicalPath(id, locale));
}

export function getAnnouncementCanonicalPath(slug: string, locale: SeoLocale): string {
    const encodedSlug = encodeURIComponent(slug);
    return locale === "en"
        ? `/en/announcements/${encodedSlug}`
        : `/tr/duyurular/${encodedSlug}`;
}

export function getAnnouncementCanonicalUrl(slug: string, locale: SeoLocale): string {
    return getAbsoluteUrl(getAnnouncementCanonicalPath(slug, locale));
}

export function getConceptCanonicalPath(slug: string, locale: SeoLocale): string {
    const encodedSlug = encodeURIComponent(slug);
    return locale === "en"
        ? `/en/concepts/${encodedSlug}`
        : `/tr/konular/${encodedSlug}`;
}

export function getConceptCanonicalUrl(slug: string, locale: SeoLocale): string {
    return getAbsoluteUrl(getConceptCanonicalPath(slug, locale));
}

export function getWordRoute(wordName: string) {
    return {
        pathname: "/search/[word]" as const,
        // `Link` from the localized navigation layer serializes route params.
        // Supplying an encoded value here causes the percent signs themselves to
        // be encoded and bypasses the locale-aware pathname mapping.
        params: { word: wordName },
    };
}

export function getStaticRouteCanonicalPath(routeKey: RouteKey, locale: SeoLocale = "tr"): string {
    return prefixLocalePath(locale, getExternalPathTemplate(routeKey, locale));
}

export function getStaticRouteCanonicalUrl(routeKey: RouteKey, locale: SeoLocale = "tr"): string {
    return getAbsoluteUrl(getStaticRouteCanonicalPath(routeKey, locale));
}

type RedirectCandidate = {
    template: string;
    target: string;
};

type ExtraRedirectMap = Partial<Record<RouteKey, readonly string[]>>;

const EXTRA_TURKISH_DASHBOARD_REDIRECTS: ExtraRedirectMap = {
    "/dashboard/announcements": ["/dashboard/duyurular", "/tr/dashboard/duyurular"],
    "/dashboard/announcements/new": ["/dashboard/duyurular/yeni", "/tr/dashboard/duyurular/yeni"],
    "/dashboard/announcements/[id]/edit": [
        "/dashboard/duyurular/[id]/duzenle",
        "/tr/dashboard/duyurular/[id]/duzenle",
    ],
    "/dashboard/daily-words": ["/dashboard/gundelik-kelimeler", "/tr/dashboard/gundelik-kelimeler"],
    "/dashboard/daily-words/[id]/edit": [
        "/dashboard/gundelik-kelimeler/[id]/duzenle",
        "/tr/dashboard/gundelik-kelimeler/[id]/duzenle",
    ],
    "/dashboard/concepts": ["/dashboard/konular", "/tr/dashboard/konular"],
};

const LEGACY_TURKISH_WORD_BUILDER_PATH = "/fiil-cekim-olusturucu";

function getRedirectCandidates(routeKey: RouteKey): RedirectCandidate[] {
    const trTemplate = getExternalPathTemplate(routeKey, "tr");
    const enTemplate = getExternalPathTemplate(routeKey, "en");
    const canonicalTrTemplate = prefixLocalePath("tr", trTemplate);
    const canonicalEnTemplate = prefixLocalePath("en", enTemplate);
    const extraTurkishTemplates: readonly string[] = EXTRA_TURKISH_DASHBOARD_REDIRECTS[routeKey] ?? [];

    return [
        { template: trTemplate, target: canonicalTrTemplate },
        { template: enTemplate, target: canonicalTrTemplate },
        { template: prefixLocalePath("tr", enTemplate), target: canonicalTrTemplate },
        { template: prefixLocalePath("en", trTemplate), target: canonicalEnTemplate },
        ...(routeKey === "/word-builder" ? [
            { template: LEGACY_TURKISH_WORD_BUILDER_PATH, target: canonicalTrTemplate },
            { template: prefixLocalePath("tr", LEGACY_TURKISH_WORD_BUILDER_PATH), target: canonicalTrTemplate },
            { template: prefixLocalePath("en", LEGACY_TURKISH_WORD_BUILDER_PATH), target: canonicalEnTemplate },
        ] : []),
        ...extraTurkishTemplates.map((template) => ({
            template,
            target: canonicalTrTemplate,
        })),
    ];
}

export function resolveLegacyPathRedirect(pathname: string): string | null {
    const normalizedPathname = normalizePathname(pathname);

    for (const routeKey of Object.keys(pathnames) as RouteKey[]) {
        for (const candidate of getRedirectCandidates(routeKey)) {
            const params = matchPathTemplate(candidate.template, normalizedPathname);

            if (!params) {
                continue;
            }

            const targetPath = interpolatePathTemplate(candidate.target, params);

            if (targetPath !== normalizedPathname) {
                return targetPath;
            }
        }
    }

    return null;
}

export function getCanonicalPathname(pathname: string): string {
    return resolveLegacyPathRedirect(pathname) ?? normalizePathname(pathname);
}

