/** @jest-environment node */

import { GET } from "@/src/app/robots.txt/route";
import { createRobotsTxt } from "@/src/app/robots.txt/robots-content";

describe("robots.txt route", () => {
  it("advertises the sitemap index", () => {
    const robotsTxt = createRobotsTxt();
    const sitemaps = robotsTxt
      .split("\n")
      .filter((line) => line.startsWith("Sitemap: "))
      .map((line) => line.slice("Sitemap: ".length));

    expect(sitemaps).toEqual(["https://turkce-sozluk.com/sitemap.xml"]);
  });

  it("declares content usage preferences for agents", () => {
    expect(createRobotsTxt()).toContain("Content-Signal: ai-train=no, search=yes, ai-input=no");
  });

  it("blocks contribution, auth, and task form crawl traps", () => {
    const robotsTxt = createRobotsTxt();

    expect(robotsTxt).toContain("Disallow: /tr/kelime-katkisi");
    expect(robotsTxt).toContain("Disallow: /tr/kelime-katkisi/*");
    expect(robotsTxt).toContain("Disallow: /en/contribute-word");
    expect(robotsTxt).toContain("Disallow: /en/contribute-word/*");
    expect(robotsTxt).toContain("Disallow: /tr/geri-bildirim/yeni");
    expect(robotsTxt).toContain("Disallow: /en/feedback/new");
    expect(robotsTxt).toContain("Disallow: /tr/giris-yap");
    expect(robotsTxt).toContain("Disallow: /en/signin");
  });

  it("serves robots.txt as plain text", async () => {
    const response = GET();
    const robotsTxt = await response.text();

    expect(response.headers.get("Content-Type")).toContain("text/plain");
    expect(robotsTxt).toContain("User-Agent: *");
    expect(robotsTxt).toContain("User-Agent: GPTBot");
  });
});
