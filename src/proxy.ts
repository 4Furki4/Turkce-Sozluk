import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { getCanonicalPathname, normalizePathname } from "./lib/seo-utils";

const handleI18nRouting = createMiddleware(routing);

const AGENT_DISCOVERY_LINK_HEADER = '</.well-known/api-catalog>; rel="api-catalog"';
const MARKDOWN_RENDER_PATH = "/~markdown";
const MALFORMED_PATH_FALLBACK = "~not-found";
const PLAY_PATH_PREFIX = "/play";
const PLAY_ROUTE_REWRITES = new Map([
  ["/tr/oyna", `${PLAY_PATH_PREFIX}/tr`],
  ["/en/play", `${PLAY_PATH_PREFIX}/en`],
  ["/tr/oyna/kelime-kartlari", `${PLAY_PATH_PREFIX}/tr/kelime-kartlari`],
  ["/en/play/flashcards", `${PLAY_PATH_PREFIX}/en/flashcard-game`],
  ["/tr/oyna/kelime-eslestirme", `${PLAY_PATH_PREFIX}/tr/word-matching`],
  ["/en/play/word-matching", `${PLAY_PATH_PREFIX}/en/word-matching`],
  ["/tr/oyna/hizli-tur", `${PLAY_PATH_PREFIX}/tr/speed-round`],
  ["/en/play/speed-round", `${PLAY_PATH_PREFIX}/en/speed-round`],
]);

function hasMalformedPathEncoding(pathname: string): boolean {
  try {
    decodeURI(pathname);
    return false;
  } catch {
    return true;
  }
}

function getLocaleFromPath(pathname: string): "en" | "tr" {
  const locale = pathname.split("/")[1];
  return locale === "en" ? "en" : "tr";
}

function cloneRequestWithHeaders(request: NextRequest, headers: Headers): NextRequest {
  return new NextRequest(request.url, {
    headers,
    method: request.method,
  });
}

function isEnglishPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return normalized === "/en" || normalized.startsWith("/en/");
}

function isHomepagePath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return normalized === "/tr" || normalized === "/en";
}

// Next can invoke the proxy again for next-intl's internal rewrite. The first
// pass already canonicalized the visible URL; redirecting that rewrite loops.
export function isLocalizedRouteRewrite(pathname: string, canonicalPathname: string, originalPath: string | null, locale: string | null): boolean {
  if (!originalPath?.startsWith("/") || locale !== getLocaleFromPath(pathname)) return false;
  const serialize = (path: string) => new URL(path, "http://routing.local").pathname;
  return serialize(pathname) !== serialize(canonicalPathname) && serialize(originalPath) === serialize(canonicalPathname);
}

function addAgentDiscoveryHeaders(response: NextResponse, pathname: string): void {
  if (isHomepagePath(pathname)) {
    response.headers.append("Link", AGENT_DISCOVERY_LINK_HEADER);
  }
}

function acceptsMarkdown(request: NextRequest): boolean {
  const accept = request.headers.get("accept");
  return accept?.split(",").some((value) => {
    const [mediaType, ...params] = value.trim().toLowerCase().split(";");
    const q = params
      .map((param) => param.trim())
      .find((param) => param.startsWith("q="))
      ?.slice(2);

    return mediaType === "text/markdown" && q !== "0";
  }) ?? false;
}

function shouldRenderMarkdown(request: NextRequest, pathname: string): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return false;
  }

  if (normalizePathname(pathname) === MARKDOWN_RENDER_PATH) {
    return false;
  }

  return acceptsMarkdown(request);
}

function rewriteToMarkdownRenderer(request: NextRequest, canonicalPathname: string): NextResponse {
  const markdownUrl = request.nextUrl.clone();
  markdownUrl.pathname = MARKDOWN_RENDER_PATH;
  markdownUrl.search = "";
  markdownUrl.searchParams.set("path", canonicalPathname);
  return NextResponse.rewrite(markdownUrl);
}

export default function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (hasMalformedPathEncoding(pathname)) {
    const fallbackUrl = request.nextUrl.clone();
    fallbackUrl.pathname = `/${getLocaleFromPath(pathname)}/${MALFORMED_PATH_FALLBACK}`;
    fallbackUrl.search = "";
    return NextResponse.redirect(fallbackUrl, 307);
  }

  const normalizedPathname = normalizePathname(pathname);
  if (normalizedPathname === "/mcp" || normalizedPathname.startsWith("/mcp/")) {
    return NextResponse.next();
  }
  // A Play rewrite can enter the proxy again. Its internal shell path must
  // reach the route instead of receiving another locale prefix from next-intl.
  const originalPlayPath = request.headers.get("x-play-path");
  if (originalPlayPath && PLAY_ROUTE_REWRITES.get(originalPlayPath) === normalizedPathname) {
    const response = NextResponse.next();
    if (isEnglishPath(originalPlayPath)) response.headers.set("X-Robots-Tag", "noindex, follow");
    return response;
  }
  const canonicalPathname = getCanonicalPathname(normalizedPathname);
  if (isLocalizedRouteRewrite(normalizedPathname, canonicalPathname, request.headers.get("x-current-path"), request.headers.get("x-next-intl-locale"))) {
    const response = NextResponse.next();
    if (isEnglishPath(canonicalPathname)) response.headers.set("X-Robots-Tag", "noindex, follow");
    addAgentDiscoveryHeaders(response, canonicalPathname);
    return response;
  }

  if (shouldRenderMarkdown(request, normalizedPathname)) {
    return rewriteToMarkdownRenderer(request, canonicalPathname);
  }

  if (canonicalPathname !== normalizedPathname) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = canonicalPathname;
    const response = NextResponse.redirect(redirectUrl, 308);
    addAgentDiscoveryHeaders(response, canonicalPathname);
    return response;
  }

  const playPath = PLAY_ROUTE_REWRITES.get(canonicalPathname);

  if (playPath) {
    const playUrl = request.nextUrl.clone();
    playUrl.pathname = playPath;
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-play-path", canonicalPathname);
    requestHeaders.set("x-next-intl-locale", getLocaleFromPath(canonicalPathname));

    return NextResponse.rewrite(playUrl, { request: { headers: requestHeaders } });
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-current-path", canonicalPathname);
  requestHeaders.set("x-current-url", `${canonicalPathname}${request.nextUrl.search}`);

  const response = handleI18nRouting(cloneRequestWithHeaders(request, requestHeaders));

  if (isEnglishPath(canonicalPathname)) {
    response.headers.set("X-Robots-Tag", "noindex, follow");
  }

  addAgentDiscoveryHeaders(response, canonicalPathname);

  return response;
}

export const config = {
  matcher: [
    "/((?!api|mcp/|_next|_vercel|.*\\..*|mcp$).*)",
    "/([\\w-]+)?/search/(.+)",
    "/([\\w-]+)?/arama/(.+)",
  ],
};
