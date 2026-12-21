"use client";

import React, { useState } from "react";
import {
  Button,
  Chip,
  Input,
  Select,
  SelectItem,
  Textarea,
} from "@heroui/react";
import {
  Archive,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Link } from "@/src/i18n/routing";
import { MIN_CONCEPT_WORDS_FOR_PUBLISH } from "@/src/lib/concept-pages";
import { api, type RouterOutputs } from "@/src/trpc/react";

type ConceptStatusFilter = "all" | "draft" | "published" | "archived";
type ConceptDetailOutput = RouterOutputs["admin"]["conceptPages"]["getById"];

type EditableWordRow = {
  wordId: number;
  wordName: string;
  firstMeaning: string;
  partOfSpeech: string | null;
  sectionTitleTr: string;
  noteTr: string;
};

type EditableFaqRow = {
  question: string;
  answer: string;
};

const CONTROL_INPUT_CLASSES = {
  label: "text-xs font-medium text-muted-foreground pb-1",
  inputWrapper:
    "h-10 min-h-10 rounded-md border border-border bg-background/60 shadow-none data-[hover=true]:border-primary/40 group-data-[focus=true]:border-primary",
  input: "text-sm",
};

const CONTROL_SELECT_CLASSES = {
  label: "text-xs font-medium text-muted-foreground pb-1",
  trigger:
    "h-10 min-h-10 rounded-md border border-border bg-background/60 shadow-none data-[hover=true]:border-primary/40",
  value: "text-sm",
};

const TEXTAREA_CLASSES = {
  label: "text-xs font-medium text-muted-foreground pb-1",
  inputWrapper:
    "rounded-md border border-border bg-background/60 shadow-none data-[hover=true]:border-primary/40 group-data-[focus=true]:border-primary",
  input: "text-sm leading-relaxed",
};

export function ConceptsDashboard() {
  const t = useTranslations("Dashboard.concepts");
  const utils = api.useUtils();

  const [statusFilter, setStatusFilter] = useState<ConceptStatusFilter>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [topicInput, setTopicInput] = useState("");
  const [targetWordCount, setTargetWordCount] = useState("28");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const runtimeQuery = api.admin.conceptPages.runtimeStatus.useQuery();
  const opportunitiesQuery = api.admin.conceptPages.discoverOpportunities.useQuery({
    limit: 10,
  });
  const listQuery = api.admin.conceptPages.list.useQuery({
    status: statusFilter,
    search: searchTerm.trim() || undefined,
    page: 1,
    limit: 30,
  });
  const detailQuery = api.admin.conceptPages.getById.useQuery(
    { id: selectedId ?? 0 },
    { enabled: selectedId !== null },
  );

  const invalidateAll = async () => {
    await Promise.all([
      utils.admin.conceptPages.list.invalidate(),
      utils.admin.conceptPages.discoverOpportunities.invalidate(),
      selectedId !== null
        ? utils.admin.conceptPages.getById.invalidate({ id: selectedId })
        : Promise.resolve(),
    ]);
  };

  const generateMutation = api.admin.conceptPages.generateDraft.useMutation({
    onSuccess: async (result) => {
      toast.success(
        t("messages.generated", {
          title: result.page.titleTr,
          count: result.wordCount,
        }),
      );
      setTopicInput("");
      setSelectedId(result.id);
      await invalidateAll();
    },
    onError: (error) => {
      toast.error(error.message || t("messages.generateFailed"));
    },
  });

  const updateMutation = api.admin.conceptPages.update.useMutation({
    onSuccess: async () => {
      toast.success(t("messages.saved"));
      await invalidateAll();
    },
    onError: (error) => {
      toast.error(error.message || t("messages.saveFailed"));
    },
  });

  const statusMutation = api.admin.conceptPages.setStatus.useMutation({
    onSuccess: async (updated) => {
      toast.success(
        updated.status === "published"
          ? t("messages.published")
          : updated.status === "archived"
            ? t("messages.archived")
            : t("messages.movedToDraft"),
      );
      await invalidateAll();
    },
    onError: (error) => {
      toast.error(error.message || t("messages.statusFailed"));
    },
  });

  const deleteMutation = api.admin.conceptPages.delete.useMutation({
    onSuccess: async (deleted) => {
      toast.success(t("messages.deleted"));
      if (selectedId === deleted.id) {
        setSelectedId(null);
      }
      setConfirmDeleteId(null);
      await invalidateAll();
    },
    onError: (error) => {
      toast.error(error.message || t("messages.deleteFailed"));
    },
  });

  const handleGenerate = (params?: {
    topic?: string;
    strategy?: "auto" | "meaning_attribute" | "word_attribute" | "origin_language" | "keyword_cluster";
    topicKey?: string;
  }) => {
    const count = Number(targetWordCount) || 28;
    generateMutation.mutate({
      topic: params?.topic,
      strategy: params?.strategy ?? (params?.topic ? "keyword_cluster" : "auto"),
      topicKey: params?.topicKey,
      targetWordCount: count,
    });
  };

  const handleCopyShare = async (text: string | null | undefined, pageSlug: string) => {
    const fallback = `https://turkce-sozluk.com/tr/konular/${pageSlug}`;
    const content = text?.trim() ? text.trim() : fallback;
    try {
      await navigator.clipboard.writeText(content);
      toast.success(t("messages.copiedShare"));
    } catch {
      toast.error(t("messages.copyFailed"));
    }
  };

  const counts = listQuery.data?.counts ?? { draft: 0, published: 0, archived: 0 };
  const items = listQuery.data?.items ?? [];
  const runtime = runtimeQuery.data;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <Compass className="h-6 w-6 text-primary" aria-hidden="true" />
            <span>{t("title")}</span>
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            {t("subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {runtime ? (
            <Chip
              size="sm"
              variant="flat"
              color={runtime.activeProvider === "deterministic" ? "default" : "primary"}
              className="rounded-md"
            >
              {t("runtimeBadge", {
                provider: runtime.activeProvider,
                model: runtime.model,
              })}
            </Chip>
          ) : null}
          <Link
            href="/concepts"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background/60 px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
          >
            <span>{t("viewPublicHub")}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Concept Agent Generator */}
      <section className="rounded-md border border-border bg-background/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{t("agent.title")}</span>
          </h2>
          <span className="text-xs text-muted-foreground">
            {t("agent.draftOnlyHint")}
          </span>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            handleGenerate({
              topic: topicInput.trim() || undefined,
              strategy: topicInput.trim() ? "keyword_cluster" : "auto",
            });
          }}
          className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_9rem_auto_auto] md:items-end"
        >
          <Input
            label={t("agent.topicLabel")}
            labelPlacement="outside"
            placeholder={t("agent.topicPlaceholder")}
            value={topicInput}
            onValueChange={setTopicInput}
            classNames={CONTROL_INPUT_CLASSES}
          />
          <Select
            label={t("agent.wordCountLabel")}
            labelPlacement="outside"
            selectedKeys={new Set([targetWordCount])}
            onSelectionChange={(keys) => {
              const selected = Array.from(keys)[0];
              if (typeof selected === "string") setTargetWordCount(selected);
            }}
            classNames={CONTROL_SELECT_CLASSES}
          >
            <SelectItem key="20">20</SelectItem>
            <SelectItem key="28">28</SelectItem>
            <SelectItem key="40">40</SelectItem>
          </Select>
          <Button
            type="submit"
            color="primary"
            radius="md"
            isLoading={generateMutation.isPending}
            startContent={!generateMutation.isPending ? <Wand2 className="h-4 w-4" /> : undefined}
            className="h-10 min-h-10 px-4 text-sm font-medium"
          >
            {t("agent.generateButton")}
          </Button>
          <Button
            type="button"
            variant="bordered"
            radius="md"
            isDisabled={generateMutation.isPending}
            onPress={() => handleGenerate({ strategy: "auto" })}
            startContent={<Sparkles className="h-4 w-4 text-primary" />}
            className="h-10 min-h-10 border-primary/40 bg-background/50 px-4 text-sm font-medium"
          >
            {t("agent.autoPickButton")}
          </Button>
        </form>

        {/* Opportunities mined from DB */}
        <div className="mt-5 border-t border-border/70 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("agent.opportunitiesTitle")}
            </h3>
            <Button
              size="sm"
              variant="light"
              isLoading={opportunitiesQuery.isFetching}
              onPress={() => void opportunitiesQuery.refetch()}
              startContent={<RefreshCw className="h-3.5 w-3.5" />}
              className="h-8 min-h-8 text-xs"
            >
              {t("agent.refresh")}
            </Button>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(opportunitiesQuery.data ?? []).slice(0, 6).map((opp) => (
              <div
                key={opp.topicKey}
                className="flex flex-col justify-between gap-2 rounded-md border border-border/70 bg-background/50 p-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {opp.label}
                    </span>
                    {opp.candidateCount > 0 ? (
                      <span className="shrink-0 rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs text-primary">
                        {opp.candidateCount}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {opp.rationaleTr}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="flat"
                  color="primary"
                  radius="md"
                  isDisabled={generateMutation.isPending}
                  onPress={() =>
                    handleGenerate({
                      topic: opp.query,
                      strategy: opp.strategy,
                      topicKey: opp.topicKey,
                    })
                  }
                  className="h-8 min-h-8 w-full text-xs font-medium"
                >
                  {t("agent.draftFromOpportunity")}
                </Button>
              </div>
            ))}
          </div>
        </div>

        <details className="mt-4 rounded-md border border-border/70 bg-background/50 px-3 py-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium text-foreground">
            {t("agent.externalHookTitle")}
          </summary>
          <div className="mt-2 space-y-1.5 font-mono text-[11px] break-all">
            <p>GET /api/agent/concept-pages?mode=opportunities</p>
            <p>GET /api/agent/concept-pages?mode=mine&amp;topic=bitkiler</p>
            <p>POST /api/agent/concept-pages &#123;&quot;action&quot;:&quot;generate&quot;,&quot;topic&quot;:&quot;bitkiler&quot;&#125;</p>
            <p>GET /api/agent/concept-pages?mode=published</p>
          </div>
        </details>
      </section>

      {/* Filter bar + List */}
      <section className="rounded-md border border-border bg-background/40 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <Input
            label={t("filters.searchLabel")}
            labelPlacement="outside"
            placeholder={t("filters.searchPlaceholder")}
            value={searchTerm}
            onValueChange={setSearchTerm}
            startContent={<Search className="h-4 w-4 text-muted-foreground" />}
            classNames={CONTROL_INPUT_CLASSES}
          />
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", counts.draft + counts.published + counts.archived],
                ["draft", counts.draft],
                ["published", counts.published],
                ["archived", counts.archived],
              ] as const
            ).map(([status, count]) => (
              <Button
                key={status}
                size="sm"
                radius="md"
                variant={statusFilter === status ? "solid" : "bordered"}
                color={statusFilter === status ? "primary" : "default"}
                onPress={() => setStatusFilter(status)}
                className="h-10 min-h-10 border-border/80 px-3 text-xs font-medium"
              >
                {t(`statuses.${status}`)} ({count})
              </Button>
            ))}
          </div>
        </div>

        <div className="mt-4 divide-y divide-border/70">
          {listQuery.isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t("loading")}
            </p>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("empty")}
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 py-4 first:pt-2 last:pb-0 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip
                      size="sm"
                      variant="flat"
                      color={
                        item.status === "published"
                          ? "success"
                          : item.status === "archived"
                            ? "default"
                            : "warning"
                      }
                      className="rounded-md"
                    >
                      {t(`statuses.${item.status}`)}
                    </Chip>
                    <span className="rounded-md border border-border/70 bg-background/60 px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {t("wordCountBadge", { count: item.wordCount })}
                    </span>
                    {item.generatedBy ? (
                      <span className="rounded-md border border-border/70 bg-background/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {item.generatedBy}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-base font-semibold text-foreground [overflow-wrap:anywhere]">
                    {item.titleTr}
                  </h3>
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {item.summaryTr}
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    /tr/konular/{item.slug}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    radius="md"
                    variant={selectedId === item.id ? "solid" : "flat"}
                    color="primary"
                    onPress={() => setSelectedId(selectedId === item.id ? null : item.id)}
                    startContent={<PenLine className="h-3.5 w-3.5" />}
                    className="h-9 min-h-9 px-3 text-xs font-medium"
                  >
                    {selectedId === item.id ? t("actions.closeEditor") : t("actions.review")}
                  </Button>

                  {item.status !== "published" ? (
                    <Button
                      size="sm"
                      radius="md"
                      color="success"
                      variant="flat"
                      isLoading={statusMutation.isPending}
                      isDisabled={item.wordCount < MIN_CONCEPT_WORDS_FOR_PUBLISH}
                      onPress={() =>
                        statusMutation.mutate({ id: item.id, status: "published" })
                      }
                      startContent={<CheckCircle2 className="h-3.5 w-3.5" />}
                      className="h-9 min-h-9 px-3 text-xs font-medium"
                    >
                      {t("actions.publish")}
                    </Button>
                  ) : (
                    <>
                      <Link
                        href={{ pathname: "/concepts/[slug]", params: { slug: item.slug } }}
                        target="_blank"
                        className="inline-flex h-9 items-center gap-1 rounded-md border border-border bg-background/60 px-3 text-xs font-medium text-foreground hover:border-primary/40 hover:text-primary"
                      >
                        <span>{t("actions.open")}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                      <Button
                        size="sm"
                        radius="md"
                        variant="bordered"
                        isLoading={statusMutation.isPending}
                        onPress={() =>
                          statusMutation.mutate({ id: item.id, status: "draft" })
                        }
                        className="h-9 min-h-9 border-border/80 px-3 text-xs"
                      >
                        {t("actions.unpublish")}
                      </Button>
                    </>
                  )}

                  <Button
                    size="sm"
                    radius="md"
                    variant="bordered"
                    onPress={() => void handleCopyShare(item.shareCopyTr, item.slug)}
                    startContent={<Copy className="h-3.5 w-3.5" />}
                    className="h-9 min-h-9 border-border/80 px-3 text-xs"
                  >
                    {t("actions.copyShare")}
                  </Button>

                  {item.status !== "archived" ? (
                    <Button
                      size="sm"
                      radius="md"
                      variant="light"
                      isIconOnly
                      aria-label={t("actions.archive")}
                      onPress={() =>
                        statusMutation.mutate({ id: item.id, status: "archived" })
                      }
                      className="h-9 min-h-9 w-9 min-w-9 text-muted-foreground"
                    >
                      <Archive className="h-4 w-4" />
                    </Button>
                  ) : null}

                  {confirmDeleteId === item.id ? (
                    <Button
                      size="sm"
                      radius="md"
                      color="danger"
                      isLoading={deleteMutation.isPending}
                      onPress={() => deleteMutation.mutate({ id: item.id })}
                      className="h-9 min-h-9 px-3 text-xs font-medium"
                    >
                      {t("actions.confirmDelete")}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      radius="md"
                      variant="light"
                      color="danger"
                      isIconOnly
                      aria-label={t("actions.delete")}
                      onPress={() => setConfirmDeleteId(item.id)}
                      className="h-9 min-h-9 w-9 min-w-9"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Inline Review & Curation Editor */}
      {selectedId !== null ? (
        detailQuery.isLoading || !detailQuery.data ? (
          <section className="rounded-md border border-primary/40 bg-background/40 p-4 sm:p-6">
            <p className="py-6 text-sm text-muted-foreground">{t("loading")}</p>
          </section>
        ) : (
          <ConceptEditorPanel
            key={`${detailQuery.data.id}:${String(detailQuery.data.updatedAt)}`}
            detail={detailQuery.data}
            isSaving={updateMutation.isPending}
            isPublishing={updateMutation.isPending || statusMutation.isPending}
            onSave={async (payload, publishAfterSave) => {
              await updateMutation.mutateAsync(payload);
              if (publishAfterSave) {
                await statusMutation.mutateAsync({
                  id: payload.id,
                  status: "published",
                });
              }
            }}
          />
        )
      ) : null}
    </div>
  );
}

function ConceptEditorPanel({
  detail,
  isSaving,
  isPublishing,
  onSave,
}: {
  detail: ConceptDetailOutput;
  isSaving: boolean;
  isPublishing: boolean;
  onSave: (
    payload: {
      id: number;
      slug: string;
      titleTr: string;
      titleEn: string | null;
      summaryTr: string;
      summaryEn: string | null;
      introTr: string;
      introEn: string | null;
      shareCopyTr: string | null;
      faqJson: EditableFaqRow[];
      words: Array<{
        wordId: number;
        sectionTitleTr: string;
        noteTr: string | null;
        sortOrder: number;
      }>;
    },
    publishAfterSave: boolean,
  ) => Promise<void>;
}) {
  const t = useTranslations("Dashboard.concepts");
  const [slug, setSlug] = useState(detail.slug);
  const [titleTr, setTitleTr] = useState(detail.titleTr);
  const [titleEn, setTitleEn] = useState(detail.titleEn ?? "");
  const [summaryTr, setSummaryTr] = useState(detail.summaryTr);
  const [summaryEn, setSummaryEn] = useState(detail.summaryEn ?? "");
  const [introTr, setIntroTr] = useState(detail.introTr);
  const [introEn, setIntroEn] = useState(detail.introEn ?? "");
  const [shareCopyTr, setShareCopyTr] = useState(detail.shareCopyTr ?? "");
  const [faqRows, setFaqRows] = useState<EditableFaqRow[]>(() =>
    (detail.faqJson ?? []).map((item) => ({
      question: item.question,
      answer: item.answer,
    })),
  );
  const [wordRows, setWordRows] = useState<EditableWordRow[]>(() =>
    detail.words.map((item) => ({
      wordId: item.wordId,
      wordName: item.wordName,
      firstMeaning: item.firstMeaning,
      partOfSpeech: item.partOfSpeech,
      sectionTitleTr: item.sectionTitleTr,
      noteTr: item.noteTr ?? "",
    })),
  );
  const [addWordQuery, setAddWordQuery] = useState("");
  const [newWordSection, setNewWordSection] = useState("Temel Kavramlar ve Terimler");

  const wordSearchQuery = api.search.getWords.useQuery(
    { query: addWordQuery.trim() },
    { enabled: addWordQuery.trim().length >= 2 },
  );

  const handleSubmit = async (publishAfterSave: boolean) => {
    if (wordRows.length === 0) {
      toast.error(t("messages.wordsRequired"));
      return;
    }

    const cleanedFaqs = faqRows
      .map((item) => ({
        question: item.question.trim(),
        answer: item.answer.trim(),
      }))
      .filter((item) => item.question.length >= 5 && item.answer.length >= 10);

    await onSave(
      {
        id: detail.id,
        slug: slug.trim(),
        titleTr: titleTr.trim(),
        titleEn: titleEn.trim() || null,
        summaryTr: summaryTr.trim(),
        summaryEn: summaryEn.trim() || null,
        introTr: introTr.trim(),
        introEn: introEn.trim() || null,
        shareCopyTr: shareCopyTr.trim() || null,
        faqJson: cleanedFaqs,
        words: wordRows.map((row, index) => ({
          wordId: row.wordId,
          sectionTitleTr: row.sectionTitleTr.trim() || "Temel Kelimeler",
          noteTr: row.noteTr.trim() || null,
          sortOrder: index,
        })),
      },
      publishAfterSave,
    );
  };

  return (
    <section className="rounded-md border border-primary/40 bg-background/40 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {t("editor.title")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("editor.subtitle", { minWords: MIN_CONCEPT_WORDS_FOR_PUBLISH })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            radius="md"
            variant="bordered"
            isLoading={isSaving}
            onPress={() => void handleSubmit(false)}
            className="h-10 min-h-10 border-border px-4 text-sm font-medium"
          >
            {t("editor.saveDraft")}
          </Button>
          <Button
            radius="md"
            color="primary"
            isLoading={isPublishing}
            isDisabled={wordRows.length < MIN_CONCEPT_WORDS_FOR_PUBLISH}
            onPress={() => void handleSubmit(true)}
            startContent={<CheckCircle2 className="h-4 w-4" />}
            className="h-10 min-h-10 px-4 text-sm font-medium"
          >
            {t("editor.saveAndPublish")}
          </Button>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <Input
            label={t("editor.titleTr")}
            labelPlacement="outside"
            value={titleTr}
            onValueChange={setTitleTr}
            classNames={CONTROL_INPUT_CLASSES}
          />
          <Input
            label={t("editor.slug")}
            labelPlacement="outside"
            value={slug}
            onValueChange={setSlug}
            classNames={CONTROL_INPUT_CLASSES}
          />
          <Input
            label={t("editor.titleEn")}
            labelPlacement="outside"
            value={titleEn}
            onValueChange={setTitleEn}
            classNames={CONTROL_INPUT_CLASSES}
          />
          <Input
            label={t("editor.summaryEn")}
            labelPlacement="outside"
            value={summaryEn}
            onValueChange={setSummaryEn}
            classNames={CONTROL_INPUT_CLASSES}
          />
        </div>

        <Textarea
          label={t("editor.summaryTr")}
          labelPlacement="outside"
          minRows={2}
          value={summaryTr}
          onValueChange={setSummaryTr}
          classNames={TEXTAREA_CLASSES}
        />

        <Textarea
          label={t("editor.introTr")}
          labelPlacement="outside"
          minRows={4}
          value={introTr}
          onValueChange={setIntroTr}
          classNames={TEXTAREA_CLASSES}
        />

        <Textarea
          label={t("editor.introEn")}
          labelPlacement="outside"
          minRows={2}
          value={introEn}
          onValueChange={setIntroEn}
          classNames={TEXTAREA_CLASSES}
        />

        <Textarea
          label={t("editor.shareCopyTr")}
          labelPlacement="outside"
          minRows={2}
          value={shareCopyTr}
          onValueChange={setShareCopyTr}
          classNames={TEXTAREA_CLASSES}
        />

        {/* Curated Verified Words */}
        <div className="space-y-3 border-t border-border/70 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("editor.wordsTitle", { count: wordRows.length })}
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)] md:items-end">
            <Input
              label={t("editor.addWordLabel")}
              labelPlacement="outside"
              placeholder={t("editor.addWordPlaceholder")}
              value={addWordQuery}
              onValueChange={setAddWordQuery}
              classNames={CONTROL_INPUT_CLASSES}
            />
            <Input
              label={t("editor.defaultSectionLabel")}
              labelPlacement="outside"
              value={newWordSection}
              onValueChange={setNewWordSection}
              classNames={CONTROL_INPUT_CLASSES}
            />
          </div>

          {(wordSearchQuery.data?.length ?? 0) > 0 ? (
            <div className="flex flex-wrap gap-2 rounded-md border border-border/70 bg-background/50 p-2.5">
              {wordSearchQuery.data!.map((match) => {
                const alreadyAdded = wordRows.some((row) => row.wordId === match.id);
                return (
                  <Button
                    key={match.id}
                    size="sm"
                    radius="md"
                    variant="flat"
                    color={alreadyAdded ? "default" : "primary"}
                    isDisabled={alreadyAdded}
                    onPress={() => {
                      setWordRows((prev) => [
                        ...prev,
                        {
                          wordId: match.id,
                          wordName: match.name,
                          firstMeaning: "",
                          partOfSpeech: null,
                          sectionTitleTr: newWordSection.trim() || "Temel Kelimeler",
                          noteTr: "",
                        },
                      ]);
                      setAddWordQuery("");
                    }}
                    startContent={<Plus className="h-3.5 w-3.5" />}
                    className="h-8 min-h-8 text-xs"
                  >
                    {match.name}
                  </Button>
                );
              })}
            </div>
          ) : null}

          <div className="max-h-[30rem] space-y-2.5 overflow-y-auto pr-1">
            {wordRows.map((row, index) => (
              <div
                key={row.wordId}
                className="grid grid-cols-1 gap-2.5 rounded-md border border-border/70 bg-background/50 p-3 md:grid-cols-[minmax(0,11rem)_minmax(0,12rem)_minmax(0,1fr)_auto] md:items-start"
              >
                <div className="min-w-0">
                  <p lang="tr" className="font-semibold text-foreground">
                    {row.wordName}
                  </p>
                  {row.firstMeaning ? (
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {row.firstMeaning}
                    </p>
                  ) : null}
                </div>
                <Input
                  aria-label={t("editor.sectionColumn")}
                  size="sm"
                  value={row.sectionTitleTr}
                  onValueChange={(value) => {
                    setWordRows((prev) =>
                      prev.map((item, idx) =>
                        idx === index ? { ...item, sectionTitleTr: value } : item,
                      ),
                    );
                  }}
                  classNames={CONTROL_INPUT_CLASSES}
                />
                <Input
                  aria-label={t("editor.noteColumn")}
                  size="sm"
                  placeholder={t("editor.notePlaceholder")}
                  value={row.noteTr}
                  onValueChange={(value) => {
                    setWordRows((prev) =>
                      prev.map((item, idx) =>
                        idx === index ? { ...item, noteTr: value } : item,
                      ),
                    );
                  }}
                  classNames={CONTROL_INPUT_CLASSES}
                />
                <Button
                  size="sm"
                  radius="md"
                  variant="light"
                  color="danger"
                  isIconOnly
                  aria-label={t("editor.removeWord")}
                  onPress={() =>
                    setWordRows((prev) => prev.filter((_, idx) => idx !== index))
                  }
                  className="h-10 min-h-10 w-10 min-w-10"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ Items */}
        <div className="space-y-3 border-t border-border/70 pt-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("editor.faqTitle")}
            </h3>
            <Button
              size="sm"
              radius="md"
              variant="flat"
              color="primary"
              onPress={() =>
                setFaqRows((prev) => [...prev, { question: "", answer: "" }])
              }
              startContent={<Plus className="h-3.5 w-3.5" />}
              className="h-8 min-h-8 text-xs"
            >
              {t("editor.addFaq")}
            </Button>
          </div>

          {faqRows.map((faq, index) => (
            <div
              key={index}
              className="space-y-2 rounded-md border border-border/70 bg-background/50 p-3"
            >
              <div className="flex items-start gap-2">
                <Input
                  aria-label={t("editor.faqQuestion")}
                  placeholder={t("editor.faqQuestion")}
                  value={faq.question}
                  onValueChange={(value) =>
                    setFaqRows((prev) =>
                      prev.map((item, idx) =>
                        idx === index ? { ...item, question: value } : item,
                      ),
                    )
                  }
                  classNames={CONTROL_INPUT_CLASSES}
                />
                <Button
                  size="sm"
                  radius="md"
                  variant="light"
                  color="danger"
                  isIconOnly
                  aria-label={t("editor.removeFaq")}
                  onPress={() =>
                    setFaqRows((prev) => prev.filter((_, idx) => idx !== index))
                  }
                  className="h-10 min-h-10 w-10 min-w-10 shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Textarea
                aria-label={t("editor.faqAnswer")}
                placeholder={t("editor.faqAnswer")}
                minRows={2}
                value={faq.answer}
                onValueChange={(value) =>
                  setFaqRows((prev) =>
                    prev.map((item, idx) =>
                      idx === index ? { ...item, answer: value } : item,
                    ),
                  )
                }
                classNames={TEXTAREA_CLASSES}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
