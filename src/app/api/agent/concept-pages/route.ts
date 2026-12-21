import { db } from "@/db";
import { env } from "@/src/env.mjs";
import {
  conceptGenerateInputSchema,
  conceptPageCreateSchema,
} from "@/src/lib/concept-pages";
import { getBaseUrl } from "@/src/lib/seo-utils";
import {
  generateConceptDraft,
  getConceptAgentRuntimeStatus,
  persistConceptDraft,
} from "@/src/server/concept-agent";
import {
  discoverConceptOpportunities,
  mineConceptCandidates,
} from "@/src/server/concept-miner";
import { getPublishedConceptShareFeed } from "@/src/server/concept-pages";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";

function isAuthorizedAgentRequest(request: Request): boolean {
  const expectedSecret = env.CONCEPT_AGENT_SECRET || env.CRON_SECRET;
  if (!expectedSecret) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) return false;

  const provided = Buffer.from(match[1].trim(), "utf8");
  const expected = Buffer.from(expectedSecret.trim(), "utf8");
  if (provided.length !== expected.length) return false;

  return timingSafeEqual(provided, expected);
}

const agentPostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("generate"),
    topic: conceptGenerateInputSchema.shape.topic,
    strategy: conceptGenerateInputSchema.shape.strategy.default("auto"),
    topicKey: conceptGenerateInputSchema.shape.topicKey,
    targetWordCount: conceptGenerateInputSchema.shape.targetWordCount.default(28),
  }),
  z.object({
    action: z.literal("submit_draft"),
    draft: conceptPageCreateSchema,
  }),
]);

export async function GET(request: Request) {
  if (!isAuthorizedAgentRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") ?? "opportunities";

  if (mode === "opportunities") {
    const limit = Number(searchParams.get("limit") ?? 15);
    const opportunities = await discoverConceptOpportunities(
      db,
      Number.isFinite(limit) ? limit : 15,
    );
    return NextResponse.json({
      runtime: getConceptAgentRuntimeStatus(),
      opportunities,
    });
  }

  if (mode === "mine") {
    const topic = (searchParams.get("topic") ?? "").trim();
    const strategyParam = searchParams.get("strategy") ?? "keyword_cluster";
    const limit = Number(searchParams.get("limit") ?? 50);

    if (!topic) {
      return NextResponse.json(
        { error: "Missing required query parameter: topic" },
        { status: 400 },
      );
    }

    const strategy = (
      ["meaning_attribute", "word_attribute", "origin_language", "keyword_cluster"].includes(
        strategyParam,
      )
        ? strategyParam
        : "keyword_cluster"
    ) as "meaning_attribute" | "word_attribute" | "origin_language" | "keyword_cluster";

    const candidates = await mineConceptCandidates(db, {
      query: topic,
      strategy,
      maxCandidates: Number.isFinite(limit) ? limit : 50,
    });

    return NextResponse.json({
      topic,
      strategy,
      candidateCount: candidates.length,
      candidates,
    });
  }

  if (mode === "published") {
    const limit = Number(searchParams.get("limit") ?? 10);
    const pages = await getPublishedConceptShareFeed(
      Number.isFinite(limit) ? limit : 10,
    );
    const baseUrl = getBaseUrl();

    return NextResponse.json({
      items: pages.map((page) => ({
        ...page,
        url: `${baseUrl}/tr/konular/${page.slug}`,
      })),
    });
  }

  return NextResponse.json(
    { error: "Unsupported mode. Use opportunities, mine, or published." },
    { status: 400 },
  );
}

export async function POST(request: Request) {
  if (!isAuthorizedAgentRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = agentPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    if (parsed.data.action === "generate") {
      const result = await generateConceptDraft(db, {
        topic: parsed.data.topic,
        strategy: parsed.data.strategy,
        topicKey: parsed.data.topicKey,
        targetWordCount: parsed.data.targetWordCount,
      });

      return NextResponse.json(
        {
          status: "draft",
          id: result.page.id,
          slug: result.page.slug,
          titleTr: result.page.titleTr,
          wordCount: result.wordCount,
          candidateCount: result.candidateCount,
          providerUsed: result.providerUsed,
          reviewUrl: `${getBaseUrl()}/tr/panel/konular`,
        },
        { status: 201 },
      );
    }

    const { draft } = parsed.data;
    const saved = await persistConceptDraft(db, {
      ...draft,
      sourceStrategy: draft.sourceStrategy || "external_agent",
      generatedBy: draft.generatedBy || "external-agent",
    });

    return NextResponse.json(
      {
        status: "draft",
        id: saved.page.id,
        slug: saved.page.slug,
        titleTr: saved.page.titleTr,
        wordCount: saved.wordCount,
        droppedWordIds: saved.droppedWordIds,
        reviewUrl: `${getBaseUrl()}/tr/panel/konular`,
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Concept agent error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
