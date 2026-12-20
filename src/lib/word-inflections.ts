import { TurkishMorphologyEngine, countSyllables } from "@/src/lib/morphology";
import { buildVerbConjugation } from "@/src/lib/morphology/verb-conjugation";

export type WordInflectionLabelKey =
  | "InflectionPlural"
  | "InflectionAccusative"
  | "InflectionDative"
  | "InflectionLocative"
  | "InflectionAblative"
  | "InflectionGenitive"
  | "InflectionPresent"
  | "InflectionPast"
  | "InflectionFuture"
  | "InflectionAorist"
  | "InflectionNegation";

export type WordInflectionItem = {
  labelKey: WordInflectionLabelKey;
  form: string;
};

export type WordInflectionSummary = {
  kind: "noun" | "verb";
  syllableCount: number;
  items: WordInflectionItem[];
};

const SINGLE_TURKISH_WORD_PATTERN = /^[a-zçğıöşü]{2,32}$/;
const NOUN_LIKE_POS_PATTERN = /(isim|ad|sıfat|sifat|noun|adjective)/i;
const VERB_POS_PATTERN = /(fiil|eylem|verb|nsz|nsl)/i;

const engine = new TurkishMorphologyEngine();

function isSingleLowercaseTurkishWord(word: string): boolean {
  return SINGLE_TURKISH_WORD_PATTERN.test(word);
}

function getVerbStem(word: string): string | null {
  if (word.length < 4) return null;
  if (word.endsWith("mak") || word.endsWith("mek")) {
    const stem = word.slice(0, -3);
    return stem.length >= 2 && SINGLE_TURKISH_WORD_PATTERN.test(stem) ? stem : null;
  }
  return null;
}

export function buildWordInflectionSummary(
  wordName: string,
  partsOfSpeech: readonly (string | null | undefined)[],
): WordInflectionSummary | null {
  const trimmed = wordName.trim();
  if (!isSingleLowercaseTurkishWord(trimmed)) {
    return null;
  }

  const normalizedPos = partsOfSpeech
    .map((pos) => pos?.trim() ?? "")
    .filter(Boolean);

  const syllableCount = countSyllables(trimmed);
  if (syllableCount < 1) {
    return null;
  }

  const verbStem = getVerbStem(trimmed);
  const looksLikeVerb =
    Boolean(verbStem) &&
    (normalizedPos.some((pos) => VERB_POS_PATTERN.test(pos)) || normalizedPos.length === 0);

  if (looksLikeVerb && verbStem) {
    const candidates: { labelKey: WordInflectionLabelKey; form: string }[] = [];
    const specs = [
      { labelKey: "InflectionPresent" as const, selection: { tense: "presentContinuous" as const, person: "o" as const } },
      { labelKey: "InflectionPast" as const, selection: { tense: "pastSeen" as const, person: "o" as const } },
      { labelKey: "InflectionFuture" as const, selection: { tense: "future" as const, person: "o" as const } },
      { labelKey: "InflectionAorist" as const, selection: { tense: "aorist" as const, person: "o" as const } },
      { labelKey: "InflectionNegation" as const, selection: { negation: "negation" as const, tense: "presentContinuous" as const, person: "o" as const } },
    ];

    for (const spec of specs) {
      try {
        const result = buildVerbConjugation(verbStem, spec.selection);
        if (result.isValid && result.word) {
          candidates.push({ labelKey: spec.labelKey, form: result.word });
        }
      } catch {
        // Ignore unsupported irregular stem combinations
      }
    }

    if (candidates.length > 0) {
      return {
        kind: "verb",
        syllableCount,
        items: candidates,
      };
    }
  }

  const looksLikeNoun = normalizedPos.some((pos) => NOUN_LIKE_POS_PATTERN.test(pos));
  if (!looksLikeNoun) {
    return null;
  }

  const nounSpecs: { labelKey: WordInflectionLabelKey; suffixId: string }[] = [
    { labelKey: "InflectionPlural", suffixId: "noun.inflection.lAr" },
    { labelKey: "InflectionAccusative", suffixId: "noun.inflection.accusative" },
    { labelKey: "InflectionDative", suffixId: "noun.inflection.dative" },
    { labelKey: "InflectionLocative", suffixId: "noun.inflection.locative" },
    { labelKey: "InflectionAblative", suffixId: "noun.inflection.ablative" },
    { labelKey: "InflectionGenitive", suffixId: "noun.inflection.genitive" },
  ];

  const items: WordInflectionItem[] = [];
  for (const spec of nounSpecs) {
    try {
      const built = engine.buildWord({ surface: trimmed, pos: "Noun" }, [spec.suffixId]);
      if (built.finalSurface && built.finalSurface !== trimmed) {
        items.push({ labelKey: spec.labelKey, form: built.finalSurface });
      }
    } catch {
      // Skip individual suffix failure gracefully
    }
  }

  if (items.length === 0) {
    return null;
  }

  return {
    kind: "noun",
    syllableCount,
    items,
  };
}
