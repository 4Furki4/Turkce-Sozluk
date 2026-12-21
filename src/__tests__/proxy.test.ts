/** @jest-environment node */

import { NextRequest, NextResponse } from "next/server";

jest.mock("@/src/i18n/routing", () => require("@/src/test-support/mock-routing"));

jest.mock("next-intl/middleware", () => ({
  __esModule: true,
  default: () => () => NextResponse.next(),
}));

import proxy, { isLocalizedRouteRewrite } from "@/src/proxy";

describe("proxy SEO normalization", () => {
  it("allows next-intl's second pass through a Turkish internal dashboard route", () => {
    const response = proxy(new NextRequest("http://localhost:3000/tr/dashboard?view=suggestions", {
      headers: { "x-current-path": "/tr/panel", "x-next-intl-locale": "tr" },
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("still canonicalizes first-pass dashboard aliases", () => {
    const response = proxy(new NextRequest("http://localhost:3000/tr/dashboard?view=suggestions"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("http://localhost:3000/tr/panel?view=suggestions");
  });

  it("recognizes encoded word relation URLs only with matching original path and locale", () => {
    const internal = "/tr/dashboard/word-relations";
    const canonical = "/tr/panel/kelime-ilişkileri";
    const original = "/tr/panel/kelime-ili%C5%9Fkileri";
    expect(isLocalizedRouteRewrite(internal, canonical, original, "tr")).toBe(true);
    expect(isLocalizedRouteRewrite(canonical, canonical, original, "tr")).toBe(false);
    expect(isLocalizedRouteRewrite(internal, canonical, null, "tr")).toBe(false);
    expect(isLocalizedRouteRewrite(internal, canonical, "/tr/panel", "tr")).toBe(false);
    expect(isLocalizedRouteRewrite(internal, canonical, original, "en")).toBe(false);
  });

  it("permanently redirects the root path to /tr", () => {
    const response = proxy(new NextRequest("https://turkce-sozluk.com/"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://turkce-sozluk.com/tr");
    expect(response.headers.get("Link")).toBe('</.well-known/api-catalog>; rel="api-catalog"');
  });

  it("permanently redirects legacy search URLs to Turkish canonicals", () => {
    const response = proxy(new NextRequest("https://turkce-sozluk.com/search/boncukluk"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://turkce-sozluk.com/tr/arama/boncukluk");
  });

  it("normalizes mixed-locale search URLs", () => {
    const response = proxy(new NextRequest("https://turkce-sozluk.com/en/arama/boncukluk"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://turkce-sozluk.com/en/search/boncukluk");
  });

  it.each([
    ["/word-builder", "/tr/kelime-insa"],
    ["/tr/word-builder", "/tr/kelime-insa"],
    ["/fiil-cekim-olusturucu", "/tr/kelime-insa"],
    ["/tr/fiil-cekim-olusturucu", "/tr/kelime-insa"],
    ["/en/fiil-cekim-olusturucu", "/en/word-builder"],
  ])("permanently redirects word builder alias %s while preserving its query", (alias, canonical) => {
    const response = proxy(new NextRequest(`https://turkce-sozluk.com${alias}?utm_source=legacy`));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      `https://turkce-sozluk.com${canonical}?utm_source=legacy`,
    );
  });

  it("adds noindex headers to English pages", () => {
    const response = proxy(new NextRequest("https://turkce-sozluk.com/en/word-list"));
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, follow");
  });

  it("adds agent discovery link headers to localized homepage responses", () => {
    const response = proxy(new NextRequest("https://turkce-sozluk.com/tr"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Link")).toBe('</.well-known/api-catalog>; rel="api-catalog"');
  });

  it("does not add agent discovery link headers to non-homepage responses", () => {
    const response = proxy(new NextRequest("https://turkce-sozluk.com/tr/arama"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Link")).toBeNull();
  });

  it("redirects malformed localized paths to the localized not-found route", () => {
    const response = proxy(new NextRequest("https://turkce-sozluk.com/tr/kelimeler/%E0%A4%A"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://turkce-sozluk.com/tr/~not-found");
  });

  it("rewrites markdown requests to the markdown renderer", () => {
    const response = proxy(new NextRequest("https://turkce-sozluk.com/tr", {
      headers: {
        accept: "text/markdown",
      },
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBe("https://turkce-sozluk.com/~markdown?path=%2Ftr");
  });

  it("rewrites the Turkish Play home route to its dedicated shell", () => {
    const response = proxy(new NextRequest("http://localhost:3000/tr/oyna"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/play/tr",
    );
  });

  it.each([
    ["/play/tr", "/tr/oyna", "tr"],
    ["/play/en/flashcard-game", "/en/play/flashcards", "en"],
  ])("allows the internal Play rewrite %s to reach its shell", (internal, original, locale) => {
    const response = proxy(new NextRequest(`http://localhost:3000${internal}`, {
      headers: { "x-play-path": original, "x-next-intl-locale": locale },
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("rewrites the Turkish Play flashcards route to its dedicated shell", () => {
    const response = proxy(new NextRequest("http://localhost:3000/tr/oyna/kelime-kartlari"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/play/tr/kelime-kartlari",
    );
  });

  it("rewrites the English Play flashcards route to its dedicated shell", () => {
    const response = proxy(new NextRequest("http://localhost:3000/en/play/flashcards"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/play/en/flashcard-game",
    );
  });

  it("rewrites the Turkish Play word matching route to its dedicated shell", () => {
    const response = proxy(new NextRequest("http://localhost:3000/tr/oyna/kelime-eslestirme"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/play/tr/word-matching",
    );
  });

  it("rewrites the Turkish Play speed round route to its dedicated shell", () => {
    const response = proxy(new NextRequest("http://localhost:3000/tr/oyna/hizli-tur"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/play/tr/speed-round",
    );
  });

  it("rewrites the English Play speed round route to its dedicated shell", () => {
    const response = proxy(new NextRequest("http://localhost:3000/en/play/speed-round"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/play/en/speed-round",
    );
  });

  it("does not rewrite markdown requests when the client explicitly rejects markdown", () => {
    const response = proxy(new NextRequest("https://turkce-sozluk.com/tr", {
      headers: {
        accept: "text/markdown;q=0, text/html",
      },
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("bypasses locale canonicalization for the /mcp endpoint", () => {
    const postResponse = proxy(
      new NextRequest("https://turkce-sozluk.com/mcp", { method: "POST" }),
    );
    expect(postResponse.status).toBe(200);
    expect(postResponse.headers.get("location")).toBeNull();
    expect(postResponse.headers.get("x-middleware-next")).toBe("1");

    const getResponse = proxy(
      new NextRequest("https://turkce-sozluk.com/mcp", { method: "GET" }),
    );
    expect(getResponse.status).toBe(200);
    expect(getResponse.headers.get("location")).toBeNull();
    expect(getResponse.headers.get("x-middleware-next")).toBe("1");
  });
});
