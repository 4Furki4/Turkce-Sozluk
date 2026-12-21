import packageJson from "@/package.json";
import { getBaseUrl } from "@/src/lib/seo-utils";
import {
  MCP_RESOURCES,
  MCP_TOOLS,
  SUPPORTED_MCP_PROTOCOL_VERSIONS,
} from "@/src/lib/mcp-metadata";
import { NextResponse } from "next/server";

const CACHE_CONTROL = "public, max-age=3600";

function createServerCard() {
  const baseUrl = getBaseUrl();
  const endpoint = `${baseUrl}/mcp`;

  return {
    serverInfo: {
      name: "Turkish Dictionary",
      version: packageJson.version,
    },
    transport: {
      type: "streamable-http",
      endpoint,
    },
    protocolVersions: [...SUPPORTED_MCP_PROTOCOL_VERSIONS],
    capabilities: {
      tools: true,
      resources: true,
      prompts: false,
    },
    name: "com.turkce-sozluk/dictionary",
    version: packageJson.version,
    description:
      "Read-only Model Context Protocol (MCP) server for Turkish Dictionary (turkce-sozluk.com): Turkish word lookup, headword search, morphological inflection, spelling & galat-ı meşhur checks, word of the day, and curated thematic concept pages.",
    title: "Turkish Dictionary",
    websiteUrl: baseUrl,
    remotes: [
      {
        type: "streamable-http",
        url: endpoint,
      },
    ],
    tools: MCP_TOOLS.map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
    })),
    resources: MCP_RESOURCES.map((resource) => ({
      uri: resource.uri,
      name: resource.name,
      title: resource.title,
      mimeType: resource.mimeType,
    })),
  };
}

function createServerCardHeaders(): HeadersInit {
  return {
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": CACHE_CONTROL,
    "Content-Type": "application/json; charset=utf-8",
  };
}

export function GET() {
  return new NextResponse(JSON.stringify(createServerCard()), {
    headers: createServerCardHeaders(),
  });
}

export function HEAD() {
  return new NextResponse(null, {
    headers: createServerCardHeaders(),
  });
}
