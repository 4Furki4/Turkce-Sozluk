CREATE TYPE "public"."concept_page_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "concept_page_words" (
	"id" serial PRIMARY KEY NOT NULL,
	"concept_page_id" integer NOT NULL,
	"word_id" integer NOT NULL,
	"section_title_tr" varchar(120) DEFAULT 'Temel Kelimeler' NOT NULL,
	"note_tr" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "concept_pages" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(160) NOT NULL,
	"status" "concept_page_status" DEFAULT 'draft' NOT NULL,
	"topic_key" varchar(160),
	"title_tr" varchar(180) NOT NULL,
	"title_en" varchar(180),
	"summary_tr" text NOT NULL,
	"summary_en" text,
	"intro_tr" text NOT NULL,
	"intro_en" text,
	"faq_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"share_copy_tr" text,
	"source_strategy" varchar(64) DEFAULT 'manual' NOT NULL,
	"source_query" text,
	"generated_by" varchar(120),
	"author_id" varchar(255),
	"reviewed_by" varchar(255),
	"reviewed_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "concept_pages_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "concept_page_words" ADD CONSTRAINT "concept_page_words_concept_page_id_concept_pages_id_fk" FOREIGN KEY ("concept_page_id") REFERENCES "public"."concept_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_page_words" ADD CONSTRAINT "concept_page_words_word_id_words_id_fk" FOREIGN KEY ("word_id") REFERENCES "public"."words"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_pages" ADD CONSTRAINT "concept_pages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_pages" ADD CONSTRAINT "concept_pages_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "concept_page_words_page_word_uidx" ON "concept_page_words" USING btree ("concept_page_id","word_id");--> statement-breakpoint
CREATE INDEX "concept_page_words_word_idx" ON "concept_page_words" USING btree ("word_id");--> statement-breakpoint
CREATE INDEX "concept_page_words_page_order_idx" ON "concept_page_words" USING btree ("concept_page_id","sort_order","id");--> statement-breakpoint
CREATE INDEX "concept_pages_status_published_idx" ON "concept_pages" USING btree ("status","published_at","id");--> statement-breakpoint
CREATE INDEX "concept_pages_topic_key_idx" ON "concept_pages" USING btree ("topic_key");