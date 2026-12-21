/** @jest-environment node */

import { GET, HEAD } from "@/src/app/.well-known/mcp/server-card.json/route";

describe("/.well-known/mcp/server-card.json route", () => {
  it("returns MCP server discovery metadata", async () => {
    const response = GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(body.serverInfo).toEqual({
      name: "Turkish Dictionary",
      version: "0.1.0",
    });
    expect(body.transport).toEqual({
      type: "streamable-http",
      endpoint: expect.stringContaining("/mcp"),
    });
    expect(body.capabilities).toEqual({
      tools: true,
      resources: true,
      prompts: false,
    });
    expect(body.protocolVersions).toEqual(
      expect.arrayContaining(["2025-06-18", "2025-03-26", "2024-11-05"]),
    );
    expect(body.tools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "lookup_word" }),
        expect.objectContaining({ name: "inflect_word" }),
        expect.objectContaining({ name: "get_concept_page" }),
      ]),
    );
    expect(body.resources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ uri: "turkce-sozluk://word-of-the-day" }),
        expect.objectContaining({ uri: "turkce-sozluk://concepts" }),
      ]),
    );
    expect(body.remotes).toEqual([
      {
        type: "streamable-http",
        url: body.transport.endpoint,
      },
    ]);
  });

  it("returns discovery headers without a body for HEAD requests", async () => {
    const response = HEAD();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(await response.text()).toBe("");
  });
});
