import { conceptPages, conceptPageWords } from "@/db/schema/concept_pages";
import { words } from "@/db/schema/words";
import {
  conceptGenerateInputSchema,
  conceptPageCreateSchema,
  conceptPageUpdateSchema,
  MAX_CONCEPT_WORDS,
  MIN_CONCEPT_WORDS_FOR_PUBLISH,
  sanitizeAgentWordSelections,
} from "@/src/lib/concept-pages";
import {
  ensureUniqueConceptSlug,
  generateConceptDraft,
  getConceptAgentRuntimeStatus,
  persistConceptDraft,
} from "@/src/server/concept-agent";
import { discoverConceptOpportunities } from "@/src/server/concept-miner";
import { revalidateConceptPagesCache } from "@/src/server/concept-pages";
import { adminProcedure, createTRPCRouter } from "@/src/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";

export const conceptPagesAdminRouter = createTRPCRouter({
  runtimeStatus: adminProcedure.query(() => {
    return getConceptAgentRuntimeStatus();
  }),

  discoverOpportunities: adminProcedure
    .input(
      z
        .object({
          limit: z.number().int().min(4).max(30).default(12),
        })
        .optional(),
    )
    .query(async ({ ctx: { db }, input }) => {
      return discoverConceptOpportunities(db, input?.limit ?? 12);
    }),

  list: adminProcedure
    .input(
      z.object({
        status: z.enum(["all", "draft", "published", "archived"]).default("all"),
        search: z.string().trim().max(120).optional(),
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(50).default(20),
      }),
    )
    .query(async ({ ctx: { db }, input }) => {
      const { status, search, page, limit } = input;
      const offset = (page - 1) * limit;

      const conditions = [];
      if (status !== "all") {
        conditions.push(eq(conceptPages.status, status));
      }
      if (search && search.length > 0) {
        const pattern = `%${search}%`;
        conditions.push(
          or(
            ilike(conceptPages.titleTr, pattern),
            ilike(conceptPages.slug, pattern),
            ilike(conceptPages.sourceQuery, pattern),
          ),
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [rows, countRows, statusCounts] = await Promise.all([
        db
          .select({
            id: conceptPages.id,
            slug: conceptPages.slug,
            status: conceptPages.status,
            topicKey: conceptPages.topicKey,
            titleTr: conceptPages.titleTr,
            titleEn: conceptPages.titleEn,
            summaryTr: conceptPages.summaryTr,
            shareCopyTr: conceptPages.shareCopyTr,
            sourceStrategy: conceptPages.sourceStrategy,
            sourceQuery: conceptPages.sourceQuery,
            generatedBy: conceptPages.generatedBy,
            publishedAt: conceptPages.publishedAt,
            reviewedAt: conceptPages.reviewedAt,
            createdAt: conceptPages.createdAt,
            updatedAt: conceptPages.updatedAt,
            wordCount: sql<number>`(
              SELECT COUNT(*)::int
              FROM concept_page_words cpw
              WHERE cpw.concept_page_id = ${conceptPages.id}
            )`,
          })
          .from(conceptPages)
          .where(whereClause)
          .orderBy(desc(conceptPages.updatedAt), desc(conceptPages.id))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`COUNT(*)::int` })
          .from(conceptPages)
          .where(whereClause),
        db
          .select({
            status: conceptPages.status,
            count: sql<number>`COUNT(*)::int`,
          })
          .from(conceptPages)
          .groupBy(conceptPages.status),
      ]);

      const totalCount = Number(countRows[0]?.count ?? 0);
      const counts = { draft: 0, published: 0, archived: 0 };
      for (const item of statusCounts) {
        counts[item.status] = Number(item.count ?? 0);
      }

      return {
        items: rows.map((row) => ({
          ...row,
          wordCount: Number(row.wordCount ?? 0),
        })),
        counts,
        meta: {
          currentPage: page,
          totalPages: Math.max(1, Math.ceil(totalCount / limit)),
          totalCount,
        },
      };
    }),

  getById: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ ctx: { db }, input }) => {
      const [page] = await db
        .select()
        .from(conceptPages)
        .where(eq(conceptPages.id, input.id))
        .limit(1);

      if (!page) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Concept page not found",
        });
      }

      const wordRows = (await db.execute(sql`
        WITH first_meaning AS (
          SELECT DISTINCT ON (m.word_id)
            m.word_id,
            m.meaning,
            p.part_of_speech
          FROM meanings m
          LEFT JOIN part_of_speechs p ON p.id = m.part_of_speech_id
          ORDER BY m.word_id, m."order", m.id
        )
        SELECT
          cpw.id::int AS id,
          cpw.word_id::int AS "wordId",
          w.name AS "wordName",
          COALESCE(fm.meaning, '') AS "firstMeaning",
          fm.part_of_speech AS "partOfSpeech",
          cpw.section_title_tr AS "sectionTitleTr",
          cpw.note_tr AS "noteTr",
          cpw.sort_order::int AS "sortOrder"
        FROM concept_page_words cpw
        INNER JOIN words w ON w.id = cpw.word_id
        LEFT JOIN first_meaning fm ON fm.word_id = w.id
        WHERE cpw.concept_page_id = ${page.id}
        ORDER BY cpw.sort_order ASC, cpw.id ASC;
      `)) as Array<{
        id: number;
        wordId: number;
        wordName: string;
        firstMeaning: string;
        partOfSpeech: string | null;
        sectionTitleTr: string;
        noteTr: string | null;
        sortOrder: number;
      }>;

      return {
        ...page,
        words: wordRows.map((row) => ({
          id: Number(row.id),
          wordId: Number(row.wordId),
          wordName: String(row.wordName),
          firstMeaning: String(row.firstMeaning ?? ""),
          partOfSpeech: row.partOfSpeech ?? null,
          sectionTitleTr: String(row.sectionTitleTr || "Temel Kelimeler"),
          noteTr: row.noteTr ?? null,
          sortOrder: Number(row.sortOrder ?? 0),
        })),
      };
    }),

  generateDraft: adminProcedure
    .input(conceptGenerateInputSchema)
    .mutation(async ({ ctx: { db, session }, input }) => {
      try {
        const result = await generateConceptDraft(db, {
          topic: input.topic,
          strategy: input.strategy,
          topicKey: input.topicKey,
          targetWordCount: input.targetWordCount,
          authorId: session.user.id,
        });

        return {
          id: result.page.id,
          page: result.page,
          wordCount: result.wordCount,
          providerUsed: result.providerUsed,
          candidateCount: result.candidateCount,
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to generate concept draft.";
        throw new TRPCError({
          code: "BAD_REQUEST",
          message,
        });
      }
    }),

  create: adminProcedure
    .input(conceptPageCreateSchema)
    .mutation(async ({ ctx: { db, session }, input }) => {
      try {
        const result = await persistConceptDraft(db, {
          ...input,
          authorId: session.user.id,
        });

        return {
          id: result.page.id,
          page: result.page,
          wordCount: result.wordCount,
          droppedWordIds: result.droppedWordIds,
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to create concept page.";
        throw new TRPCError({
          code: "BAD_REQUEST",
          message,
        });
      }
    }),

  update: adminProcedure
    .input(conceptPageUpdateSchema)
    .mutation(async ({ ctx: { db }, input }) => {
      const { id, words: nextWords, slug, ...fields } = input;

      const [existing] = await db
        .select()
        .from(conceptPages)
        .where(eq(conceptPages.id, id))
        .limit(1);

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Concept page not found",
        });
      }

      const resolvedSlug =
        slug !== undefined && slug !== existing.slug
          ? await ensureUniqueConceptSlug(db, slug, id)
          : existing.slug;

      let verifiedWords = undefined;
      if (nextWords !== undefined) {
        const requestedIds = [...new Set(nextWords.map((item) => item.wordId))];
        const existingWords = requestedIds.length
          ? await db
              .select({ id: words.id })
              .from(words)
              .where(inArray(words.id, requestedIds))
          : [];
        const validIds = new Set(existingWords.map((row) => row.id));
        verifiedWords = sanitizeAgentWordSelections(nextWords, validIds, MAX_CONCEPT_WORDS);

        if (verifiedWords.length === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "At least one verified dictionary word is required.",
          });
        }
      }

      const updated = await db.transaction(async (tx) => {
        const [page] = await tx
          .update(conceptPages)
          .set({
            ...fields,
            slug: resolvedSlug,
            updatedAt: new Date(),
          })
          .where(eq(conceptPages.id, id))
          .returning();

        if (verifiedWords !== undefined) {
          await tx
            .delete(conceptPageWords)
            .where(eq(conceptPageWords.conceptPageId, id));

          await tx.insert(conceptPageWords).values(
            verifiedWords.map((word, index) => ({
              conceptPageId: id,
              wordId: word.wordId,
              sectionTitleTr: word.sectionTitleTr,
              noteTr: word.noteTr,
              sortOrder: index,
            })),
          );
        }

        return page;
      });

      revalidateConceptPagesCache(existing.slug);
      if (resolvedSlug !== existing.slug) {
        revalidateConceptPagesCache(resolvedSlug);
      }

      return updated;
    }),

  setStatus: adminProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        status: z.enum(["draft", "published", "archived"]),
      }),
    )
    .mutation(async ({ ctx: { db, session }, input }) => {
      const [existing] = await db
        .select()
        .from(conceptPages)
        .where(eq(conceptPages.id, input.id))
        .limit(1);

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Concept page not found",
        });
      }

      if (input.status === "published") {
        const [wordCountRow] = await db
          .select({ count: sql<number>`COUNT(*)::int` })
          .from(conceptPageWords)
          .where(eq(conceptPageWords.conceptPageId, input.id));

        const wordCount = Number(wordCountRow?.count ?? 0);
        if (wordCount < MIN_CONCEPT_WORDS_FOR_PUBLISH) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Concept page needs at least ${MIN_CONCEPT_WORDS_FOR_PUBLISH} verified words before publishing.`,
          });
        }
      }

      const now = new Date();
      const [updated] = await db
        .update(conceptPages)
        .set({
          status: input.status,
          reviewedBy: session.user.id,
          reviewedAt: now,
          publishedAt:
            input.status === "published"
              ? (existing.publishedAt ?? now)
              : existing.publishedAt,
          updatedAt: now,
        })
        .where(eq(conceptPages.id, input.id))
        .returning();

      revalidateConceptPagesCache(existing.slug);
      return updated;
    }),

  delete: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx: { db }, input }) => {
      const [deleted] = await db
        .delete(conceptPages)
        .where(eq(conceptPages.id, input.id))
        .returning();

      if (!deleted) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Concept page not found",
        });
      }

      revalidateConceptPagesCache(deleted.slug);
      return deleted;
    }),
});
