import {
  createMcpEndpointSummary,
  DEFAULT_MCP_PROTOCOL_VERSION,
  handleMcpJsonRpc,
} from "@/src/server/mcp-server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;

let mcpRatelimit: Ratelimit | null | undefined;
let isRateLimitDisabled = false;

function getMcpRatelimit(): Ratelimit | null {
  if (process.env.NODE_ENV !== "production" || isRateLimitDisabled) {
    return null;
  }

  if (mcpRatelimit !== undefined) {
    return mcpRatelimit;
  }

  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    mcpRatelimit = null;
    return null;
  }

  try {
    mcpRatelimit = new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(60, "1 m"),
      analytics: false,
      prefix: "@upstash/mcp-ratelimit",
    });
  } catch {
    mcpRatelimit = null;
  }

  return mcpRatelimit;
}

function getClientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "127.0.0.1"
  );
}

function createMcpHeaders(
  protocolVersion: string = DEFAULT_MCP_PROTOCOL_VERSION,
  extra: Record<string, string> = {},
): HeadersInit {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
    "Access-Control-Expose-Headers": "MCP-Protocol-Version",
    "Cache-Control": "no-store",
    "MCP-Protocol-Version": protocolVersion,
    ...extra,
  };
}

function requestsSseOnly(request: Request): boolean {
  const accept = (request.headers.get("accept") ?? "").toLowerCase();
  if (!accept.includes("text/event-stream")) {
    return false;
  }
  return !accept.includes("application/json") && !accept.includes("*/*") && !accept.includes("text/html");
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: createMcpHeaders(),
  });
}

export function DELETE() {
  return new NextResponse(null, {
    status: 204,
    headers: createMcpHeaders(),
  });
}

export function GET(request: Request) {
  if (requestsSseOnly(request)) {
    return new NextResponse(
      JSON.stringify({
        error: "Server-initiated SSE streams on GET are not enabled; send JSON-RPC requests via POST /mcp.",
      }),
      {
        status: 405,
        headers: createMcpHeaders(DEFAULT_MCP_PROTOCOL_VERSION, {
          Allow: "POST, DELETE, OPTIONS",
          "Content-Type": "application/json; charset=utf-8",
        }),
      },
    );
  }

  return new NextResponse(JSON.stringify(createMcpEndpointSummary()), {
    status: 200,
    headers: createMcpHeaders(DEFAULT_MCP_PROTOCOL_VERSION, {
      "Content-Type": "application/json; charset=utf-8",
    }),
  });
}

export async function POST(request: Request) {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLength = Number(contentLengthHeader);
    if (Number.isFinite(parsedLength) && parsedLength > MAX_BODY_BYTES) {
      return new NextResponse(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: {
            code: -32600,
            message: `Payload too large (maximum ${MAX_BODY_BYTES} bytes)`,
          },
        }),
        {
          status: 413,
          headers: createMcpHeaders(DEFAULT_MCP_PROTOCOL_VERSION, {
            "Content-Type": "application/json; charset=utf-8",
          }),
        },
      );
    }
  }

  const limiter = getMcpRatelimit();
  if (limiter) {
    try {
      const { success, reset } = await limiter.limit(getClientIp(request));
      if (!success) {
        const retrySeconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
        return new NextResponse(
          JSON.stringify({
            jsonrpc: "2.0",
            id: null,
            error: {
              code: -32000,
              message: "Rate limit exceeded. Please retry shortly.",
            },
          }),
          {
            status: 429,
            headers: createMcpHeaders(DEFAULT_MCP_PROTOCOL_VERSION, {
              "Content-Type": "application/json; charset=utf-8",
              "Retry-After": String(retrySeconds),
            }),
          },
        );
      }
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.toLowerCase().includes("max requests limit exceeded")
      ) {
        isRateLimitDisabled = true;
      }
      // Fail open on rate-limiter backend outages.
    }
  }

  const rawText = await request.text();
  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    return new NextResponse(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32600,
          message: `Payload too large (maximum ${MAX_BODY_BYTES} bytes)`,
        },
      }),
      {
        status: 413,
        headers: createMcpHeaders(DEFAULT_MCP_PROTOCOL_VERSION, {
          "Content-Type": "application/json; charset=utf-8",
        }),
      },
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    return new NextResponse(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32700,
          message: "Parse error: invalid JSON payload",
        },
      }),
      {
        status: 400,
        headers: createMcpHeaders(DEFAULT_MCP_PROTOCOL_VERSION, {
          "Content-Type": "application/json; charset=utf-8",
        }),
      },
    );
  }

  const outcome = await handleMcpJsonRpc(parsedBody);
  if (outcome.body === null) {
    return new NextResponse(null, {
      status: outcome.status,
      headers: createMcpHeaders(outcome.protocolVersion),
    });
  }

  return new NextResponse(JSON.stringify(outcome.body), {
    status: outcome.status,
    headers: createMcpHeaders(outcome.protocolVersion, {
      "Content-Type": "application/json; charset=utf-8",
    }),
  });
}
