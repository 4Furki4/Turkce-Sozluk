import "dotenv/config";
import { db } from "@/db";
import {
  generateConceptDraft,
  getConceptAgentRuntimeStatus,
} from "@/src/server/concept-agent";
import { discoverConceptOpportunities } from "@/src/server/concept-miner";

function parseArgs(argv: string[]) {
  const args: {
    topic?: string;
    strategy?: "auto" | "meaning_attribute" | "word_attribute" | "origin_language" | "keyword_cluster";
    count?: number;
    opportunities: boolean;
  } = { opportunities: false };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--opportunities") {
      args.opportunities = true;
    } else if (token === "--topic" && argv[i + 1]) {
      args.topic = argv[++i];
    } else if (token === "--strategy" && argv[i + 1]) {
      args.strategy = argv[++i] as typeof args.strategy;
    } else if (token === "--count" && argv[i + 1]) {
      args.count = Number(argv[++i]);
    }
  }

  return args;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const runtime = getConceptAgentRuntimeStatus();
  console.log(`[concepts:draft] Provider: ${runtime.activeProvider} (${runtime.model})`);

  if (options.opportunities) {
    const opportunities = await discoverConceptOpportunities(db, 15);
    console.log(JSON.stringify(opportunities, null, 2));
    return;
  }

  const result = await generateConceptDraft(db, {
    topic: options.topic,
    strategy: options.strategy ?? "auto",
    targetWordCount: Number.isFinite(options.count) ? options.count : 28,
  });

  console.log(
    JSON.stringify(
      {
        status: "draft",
        id: result.page.id,
        slug: result.page.slug,
        titleTr: result.page.titleTr,
        wordCount: result.wordCount,
        candidateCount: result.candidateCount,
        providerUsed: result.providerUsed,
      },
      null,
      2,
    ),
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("[concepts:draft] Failed:", error);
    process.exit(1);
  });
