import packageJson from "@/package.json";

export const SUPPORTED_MCP_PROTOCOL_VERSIONS = [
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
] as const;

export const DEFAULT_MCP_PROTOCOL_VERSION = "2025-03-26";

export const MCP_SERVER_INFO = {
  name: "Turkish Dictionary",
  title: "Turkish Dictionary (Türkçe Sözlük)",
  version: packageJson.version,
} as const;

export const MCP_SERVER_INSTRUCTIONS =
  "Read-only Turkish Dictionary MCP server for turkce-sozluk.com. " +
  "Use these tools for verified Turkish word definitions, etymology, grammatical inflections, " +
  "spelling checks (sık yapılan yanlışlar and galat-ı meşhur), word of the day, and curated thematic concept pages. " +
  "When answering users, cite the canonical https://turkce-sozluk.com URL returned by the tool.";

export type McpToolAnnotation = {
  readOnlyHint: true;
  destructiveHint: false;
  idempotentHint: true;
  openWorldHint: false;
};

export type McpToolDescriptor = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: McpToolAnnotation;
};

export type McpResourceDescriptor = {
  uri: string;
  name: string;
  title: string;
  description: string;
  mimeType: "application/json";
};

const READ_ONLY_ANNOTATIONS: McpToolAnnotation = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

export const MCP_TOOLS: readonly McpToolDescriptor[] = [
  {
    name: "lookup_word",
    title: "Lookup Turkish Word",
    description:
      "Look up a Turkish word in turkce-sozluk.com and return its meanings, part of speech, etymology/root, example sentences, morphological inflections, spelling notes, related words, and canonical URL.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["word"],
      properties: {
        word: {
          type: "string",
          minLength: 1,
          maxLength: 120,
          description: "Exact Turkish word or phrase to look up (e.g. 'yakamoz', 'papatya', 'gelmek').",
        },
      },
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "search_words",
    title: "Search Turkish Headwords",
    description:
      "Search Turkish Dictionary headwords by exact, prefix, or substring match and return ranked word matches with their first meaning and canonical URLs.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["query"],
      properties: {
        query: {
          type: "string",
          minLength: 2,
          maxLength: 80,
          description: "Search term of at least 2 characters (e.g. 'deniz', 'çiçek').",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 20,
          default: 10,
          description: "Maximum number of matching words to return (1-20, default 10).",
        },
      },
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "inflect_word",
    title: "Inflect or Conjugate Turkish Word",
    description:
      "Generate deterministic Turkish noun case inflections (plural, accusative, dative, locative, ablative, genitive) or verb conjugations (present continuous, seen past, future, aorist, negation) with vowel harmony and consonant mutation rules.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["word"],
      properties: {
        word: {
          type: "string",
          minLength: 2,
          maxLength: 32,
          description:
            "Single Turkish word (e.g. 'kitap', 'ağaç', or infinitive verb like 'gelmek').",
        },
        partOfSpeech: {
          type: "string",
          enum: ["auto", "noun", "verb"],
          default: "auto",
          description:
            "Force 'noun' or 'verb' inflection, or leave as 'auto' (conjugates -mak/-mek as verb, otherwise inflects as noun).",
        },
      },
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "check_spelling",
    title: "Check Turkish Spelling & Galat-ı Meşhur",
    description:
      "Check whether a Turkish word or phrase appears in the curated common misspellings list (sık yapılan yanlışlar) or galat-ı meşhur (commonly misused expressions) guide.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["query"],
      properties: {
        query: {
          type: "string",
          minLength: 2,
          maxLength: 100,
          description: "Word or phrase to verify (e.g. 'yalnış', 'herkez', 'şarj', 'mütevazi').",
        },
      },
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "get_word_of_the_day",
    title: "Get Turkish Word of the Day",
    description:
      "Return the featured Turkish Word of the Day (günün kelimesi) for today or a specified YYYY-MM-DD date, with its primary meaning, etymology, and canonical URL.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        date: {
          type: "string",
          pattern: "^\\d{4}-\\d{2}-\\d{2}$",
          description: "Optional ISO date (YYYY-MM-DD). Defaults to today's latest available word.",
        },
      },
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "list_concept_pages",
    title: "List Thematic Concept Pages",
    description:
      "List published thematic Turkish vocabulary guides (konu sözlükleri, e.g. plant words, maritime terms, origin clusters) with word counts, sample words, and canonical URLs.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 30,
          default: 15,
          description: "Maximum number of published concept pages to return (1-30, default 15).",
        },
      },
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "get_concept_page",
    title: "Get Thematic Concept Page",
    description:
      "Fetch a published thematic Turkish vocabulary guide (konu sözlüğü) by slug, including its introduction, grouped vocabulary sections, definitions, etymologies, FAQs, and canonical word URLs.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["slug"],
      properties: {
        slug: {
          type: "string",
          minLength: 2,
          maxLength: 160,
          description:
            "Concept page slug returned by list_concept_pages (e.g. 'bitkiler-ile-ilgili-turkce-kelimeler').",
        },
      },
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
] as const;

export const MCP_RESOURCES: readonly McpResourceDescriptor[] = [
  {
    uri: "turkce-sozluk://word-of-the-day",
    name: "word-of-the-day",
    title: "Turkish Word of the Day",
    description:
      "Today's featured Turkish word (günün kelimesi) with definition, origin, and canonical link.",
    mimeType: "application/json",
  },
  {
    uri: "turkce-sozluk://concepts",
    name: "concepts",
    title: "Published Concept Pages",
    description: "Index of published thematic Turkish vocabulary pages (konu sözlükleri).",
    mimeType: "application/json",
  },
  {
    uri: "turkce-sozluk://misspellings",
    name: "misspellings",
    title: "Common Turkish Misspellings",
    description: "Curated list of frequently misspelled Turkish words and their correct forms.",
    mimeType: "application/json",
  },
  {
    uri: "turkce-sozluk://galati-meshur",
    name: "galati-meshur",
    title: "Galat-ı Meşhur Guide",
    description:
      "Curated Turkish galat-ı meşhur entries explaining widespread usage mistakes and original meanings.",
    mimeType: "application/json",
  },
] as const;
