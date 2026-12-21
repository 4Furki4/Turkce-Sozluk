import { InferInsertModel, InferSelectModel, relations } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./users";
import { words } from "./words";

export type ConceptPageFaqItem = {
  question: string;
  answer: string;
};

export const conceptPageStatusEnum = pgEnum("concept_page_status", [
  "draft",
  "published",
  "archived",
]);

export const conceptPages = pgTable(
  "concept_pages",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 160 }).notNull().unique(),
    status: conceptPageStatusEnum("status").notNull().default("draft"),
    topicKey: varchar("topic_key", { length: 160 }),
    titleTr: varchar("title_tr", { length: 180 }).notNull(),
    titleEn: varchar("title_en", { length: 180 }),
    summaryTr: text("summary_tr").notNull(),
    summaryEn: text("summary_en"),
    introTr: text("intro_tr").notNull(),
    introEn: text("intro_en"),
    faqJson: jsonb("faq_json")
      .$type<ConceptPageFaqItem[]>()
      .notNull()
      .default([]),
    shareCopyTr: text("share_copy_tr"),
    sourceStrategy: varchar("source_strategy", { length: 64 })
      .notNull()
      .default("manual"),
    sourceQuery: text("source_query"),
    generatedBy: varchar("generated_by", { length: 120 }),
    authorId: varchar("author_id", { length: 255 }).references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedBy: varchar("reviewed_by", { length: 255 }).references(
      () => users.id,
      { onDelete: "set null" },
    ),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("concept_pages_status_published_idx").on(
      table.status,
      table.publishedAt,
      table.id,
    ),
    index("concept_pages_topic_key_idx").on(table.topicKey),
  ],
);

export const conceptPageWords = pgTable(
  "concept_page_words",
  {
    id: serial("id").primaryKey(),
    conceptPageId: integer("concept_page_id")
      .notNull()
      .references(() => conceptPages.id, { onDelete: "cascade" }),
    wordId: integer("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    sectionTitleTr: varchar("section_title_tr", { length: 120 })
      .notNull()
      .default("Temel Kelimeler"),
    noteTr: text("note_tr"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("concept_page_words_page_word_uidx").on(
      table.conceptPageId,
      table.wordId,
    ),
    index("concept_page_words_word_idx").on(table.wordId),
    index("concept_page_words_page_order_idx").on(
      table.conceptPageId,
      table.sortOrder,
      table.id,
    ),
  ],
);

export const conceptPagesRelations = relations(
  conceptPages,
  ({ one, many }) => ({
    author: one(users, {
      fields: [conceptPages.authorId],
      references: [users.id],
      relationName: "conceptPageAuthor",
    }),
    reviewer: one(users, {
      fields: [conceptPages.reviewedBy],
      references: [users.id],
      relationName: "conceptPageReviewer",
    }),
    words: many(conceptPageWords),
  }),
);

export const conceptPageWordsRelations = relations(
  conceptPageWords,
  ({ one }) => ({
    conceptPage: one(conceptPages, {
      fields: [conceptPageWords.conceptPageId],
      references: [conceptPages.id],
    }),
    word: one(words, {
      fields: [conceptPageWords.wordId],
      references: [words.id],
    }),
  }),
);

export type SelectConceptPage = InferSelectModel<typeof conceptPages>;
export type InsertConceptPage = InferInsertModel<typeof conceptPages>;
export type SelectConceptPageWord = InferSelectModel<typeof conceptPageWords>;
export type InsertConceptPageWord = InferInsertModel<typeof conceptPageWords>;
