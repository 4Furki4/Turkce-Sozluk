# Priority 3 Playbooks: Live `/mcp` Server & OpenBot / OpenClaw Workflows

This runbook connects three compounding SEO and distribution engines built into **Turkish Dictionary (`turkce-sozluk.com`)**:

1. **Step 4 — Public Read-Only MCP Server (`/mcp`)**: Gives AI clients, coding agents, and MCP directories live access to verified Turkish definitions, morphology, spelling checks, and concept pages, returning canonical `https://turkce-sozluk.com/...` citations.
2. **Step 5 — Weekly Concept-Page & Content-Gap Loop**: Uses OpenBot / OpenClaw (or the built-in Concept Agent) to mine real database themes, cross-reference search gaps & Google Search Console opportunities, and create grounded **draft** concept pages for 1-click approval in `/tr/panel/konular`.
3. **Step 3 — Human-in-the-Loop Backlink Scout & Owned-Channel Distribution**: Turns newly published concept pages into owned-channel posts and curated, white-hat editorial outreach dossiers that **you** review and send personally.

> **Core Safety Guardrail:** Agents may read dictionary data, propose drafts, and prepare outreach dossiers, but they must **never** auto-publish pages or post automated links/comments onto third-party forums, Reddit, Ekşi Sözlük, or Wikipedia.

---

## Step 4 — Live Read-Only `/mcp` Server & AI Registry Listings

### Endpoint & Discovery URLs

- **Streamable HTTP MCP endpoint:** `https://turkce-sozluk.com/mcp`
- **MCP Server Card:** `https://turkce-sozluk.com/.well-known/mcp/server-card.json`
- **API Catalog:** `https://turkce-sozluk.com/.well-known/api-catalog`
- **Agent Skill Manifest:** `https://turkce-sozluk.com/.well-known/agent-skills/turkish-dictionary-api/SKILL.md`
- **Authentication:** None required (strictly read-only; 64 KB body limit; 60 req/min per IP fail-open rate limit in production).

### Available Read-Only Tools (7)

| Tool | Purpose |
| --- | --- |
| `lookup_word` | Full dictionary entry: meanings, part of speech, etymology/root, examples, inflections, spelling notes, concept links, canonical URL |
| `search_words` | Ranked exact/prefix/substring headword search with primary definitions |
| `inflect_word` | Deterministic Turkish noun case inflections (`-ler`, `-i`, `-e`, `-de`, `-den`, `-in`) and verb conjugations with vowel harmony & consonant mutation |
| `check_spelling` | Curated common misspellings (`sık yapılan yanlışlar`) and `galat-ı meşhur` usage notes |
| `get_word_of_the_day` | Featured Turkish Word of the Day (`günün kelimesi`) for today or a `YYYY-MM-DD` date |
| `list_concept_pages` | Index of published thematic concept pages (`/tr/konular`) |
| `get_concept_page` | Full thematic concept page by slug with grouped words, meanings, origins, and FAQs |

### Available Read-Only Resources (4)

- `turkce-sozluk://word-of-the-day`
- `turkce-sozluk://concepts`
- `turkce-sozluk://misspellings`
- `turkce-sozluk://galati-meshur`

### Quick `curl` Verification

Run these against production (or `http://localhost:3000/mcp` locally):

```bash
# 1. Inspect endpoint discovery summary
curl -s https://turkce-sozluk.com/mcp | jq .

# 2. Initialize MCP handshake
curl -s -X POST https://turkce-sozluk.com/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"curl-check","version":"1.0"}}}' | jq .

# 3. List all read-only tools
curl -s -X POST https://turkce-sozluk.com/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' | jq '.result.tools[].name'

# 4. Call morphology inflection tool (no DB needed)
curl -s -X POST https://turkce-sozluk.com/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"inflect_word","arguments":{"word":"kitap","partOfSpeech":"noun"}}}' | jq '.result.structuredContent'

# 5. Look up a word
curl -s -X POST https://turkce-sozluk.com/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"lookup_word","arguments":{"word":"yakamoz"}}}' | jq '.result.structuredContent.url'

# 6. Read a resource
curl -s -X POST https://turkce-sozluk.com/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":5,"method":"resources/read","params":{"uri":"turkce-sozluk://concepts"}}' | jq '.result.contents[0].text | fromjson'
```

### Ready-to-Paste MCP Client Configs

#### Cursor (`.cursor/mcp.json`) / Streamable HTTP clients

```json
{
  "mcpServers": {
    "turkish-dictionary": {
      "url": "https://turkce-sozluk.com/mcp"
    }
  }
}
```

#### Antigravity (`mcp_config.json`)

```json
{
  "mcpServers": {
    "turkish-dictionary": {
      "serverUrl": "https://turkce-sozluk.com/mcp"
    }
  }
}
```

#### Claude Desktop (via `mcp-remote` bridge if remote HTTP connectors are unavailable)

```json
{
  "mcpServers": {
    "turkish-dictionary": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://turkce-sozluk.com/mcp"]
    }
  }
}
```

#### OpenClaw / OpenBot

Add `https://turkce-sozluk.com/mcp` as a remote `streamable-http` MCP server with no auth headers, or let OpenBot discover it automatically from `https://turkce-sozluk.com/.well-known/mcp/server-card.json`.

### High-Authority MCP Registry Listings (Legitimate Backlinks + AI Discovery)

Submit `https://turkce-sozluk.com/mcp` (and the GitHub repo / website URL) to these developer directories once deployed:

1. **Smithery (`smithery.ai`)** — Remote Streamable HTTP server listing.
2. **Glama (`glama.ai/mcp/servers`)** — Submit `https://turkce-sozluk.com/.well-known/mcp/server-card.json`.
3. **Official MCP Registry & `punkpeye/awesome-mcp-servers` (GitHub PR)** — Category: *Reference / Knowledge / Language*.

**Copy-paste submission metadata:**

- **Name:** `Turkish Dictionary (Türkçe Sözlük)`
- **Identifier:** `com.turkce-sozluk/dictionary`
- **Homepage:** `https://turkce-sozluk.com`
- **Endpoint:** `https://turkce-sozluk.com/mcp`
- **Transport:** `streamable-http` (stateless, unauthenticated, read-only)
- **Short description (EN):** `Read-only Turkish dictionary, etymology, deterministic Turkish morphology/inflection engine, spelling & galat-ı meşhur checker, and curated thematic vocabulary guides for turkce-sozluk.com.`
- **Short description (TR):** `turkce-sozluk.com için salt okunur Türkçe sözlük, köken bilgisi, deterministik ek/çekim motoru, yazım yanlışı ve galat-ı meşhur denetleyici MCP sunucusu.`

---

## Step 5 — Weekly Concept-Page & Content-Gap Loop (OpenBot / OpenClaw)

### Prerequisites

Set `CONCEPT_AGENT_SECRET` in the target environment (`.env.local` locally, or the Pi environment file for development/production). Optionally configure `GEMINI_API_KEY` (or `OPENAI_API_KEY`) so `action: "generate"` uses an LLM writer instead of the deterministic template fallback.

```bash
export TD_BASE_URL="https://turkce-sozluk.com"
export CONCEPT_AGENT_SECRET="replace-with-your-secret"
```

### API Reference (`/api/agent/concept-pages`)

All calls require `Authorization: Bearer $CONCEPT_AGENT_SECRET`. Every write creates a **`draft`** only.

```bash
# 1. Discover top unbuilt topic clusters from the live PostgreSQL dictionary
curl -s "$TD_BASE_URL/api/agent/concept-pages?mode=opportunities&limit=15" \
  -H "Authorization: Bearer $CONCEPT_AGENT_SECRET" | jq .

# 2. Mine DB-verified candidate words (with real wordId, meanings, origins, examples)
curl -sG "$TD_BASE_URL/api/agent/concept-pages" \
  --data-urlencode "mode=mine" \
  --data-urlencode "topic=denizcilik" \
  --data-urlencode "strategy=keyword_cluster" \
  --data-urlencode "limit=60" \
  -H "Authorization: Bearer $CONCEPT_AGENT_SECRET" | jq .

# 3A. Option A: Ask the built-in Concept Agent to generate & save a draft
curl -s -X POST "$TD_BASE_URL/api/agent/concept-pages" \
  -H "Authorization: Bearer $CONCEPT_AGENT_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "generate",
    "topic": "denizcilik",
    "strategy": "auto",
    "targetWordCount": 28
  }' | jq .

# 3B. Option B: Submit a draft authored by OpenBot / OpenClaw using ONLY mined wordIds
curl -s -X POST "$TD_BASE_URL/api/agent/concept-pages" \
  -H "Authorization: Bearer $CONCEPT_AGENT_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "submit_draft",
    "draft": {
      "slug": "denizcilik-ile-ilgili-turkce-kelimeler",
      "titleTr": "Denizcilik ile İlgili Türkçe Kelimeler",
      "titleEn": "Turkish Maritime Vocabulary",
      "summaryTr": "Denizcilik, gemi bölümleri ve rüzgâr adlarıyla ilgili 25 temel Türkçe sözcük ve kökenleri.",
      "introTr": "Türkçe denizcilik söz varlığı Akdeniz ve Karadeniz kültürlerinin izlerini taşır; bu dizin gemi, rüzgâr ve seyir terimlerini anlamları ve kökenleriyle bir araya getirir.",
      "shareCopyTr": "Türkçedeki denizcilik kelimelerinin kaçı İtalyanca ve Rumca kökenli? Yeni konu sözlüğümüz yayında:",
      "faqJson": [
        {
          "question": "Türkçedeki denizcilik terimleri hangi dillerden gelmiştir?",
          "answer": "Birçok gemi ve rüzgâr terimi İtalyanca, Venedikçe ve Rumca kökenlidir."
        }
      ],
      "words": [
        { "wordId": 123, "sectionTitleTr": "Gemi ve Tekne Terimleri", "noteTr": "İtalyanca kökenli temel denizcilik terimi." }
      ]
    }
  }' | jq .
```

### Pairing with Search Gaps & GSC Positions 11–30

Before picking each week's 2–3 concept topics, have OpenBot check three high-intent signals:

1. **Database tag & origin opportunities:** `GET /api/agent/concept-pages?mode=opportunities&limit=15`
2. **Admin Search Gaps & Content Quality dashboards (manual export or weekly summary):**
   - `/tr/panel/arama-bosluklari` — recurring queries visitors searched for
   - `/tr/panel/icerik-kalitesi` — thin entries needing examples, etymology, or thematic context
3. **Google Search Console (Performance → Queries, last 28 days):** filter for queries with **average position between 11 and 30** and rising impressions. Grouping those themes into a rich concept page creates internal links directly to the individual `/tr/arama/{word}` pages that are close to page 1.

### Copy-Paste OpenBot / OpenClaw Weekly Prompt (Step 5)

Schedule this as a weekly heartbeat (e.g., **Mondays 09:00 Europe/Istanbul**):

```markdown
You are the editorial research assistant for Turkish Dictionary (https://turkce-sozluk.com).

Goal: Create 2 high-value, DB-grounded Turkish concept page DRAFTS per week. Never publish directly.

Workflow:
1. Call GET ${TD_BASE_URL}/api/agent/concept-pages?mode=opportunities&limit=15 with Bearer ${CONCEPT_AGENT_SECRET}.
2. Also review any weekly GSC position 11-30 queries or search-gap notes provided in my workspace memory.
3. Choose the 2 highest-value thematic topics that do NOT duplicate an already-published slug (verify via GET ${TD_BASE_URL}/api/agent/concept-pages?mode=published&limit=50).
4. For each chosen topic:
   a. Call GET ${TD_BASE_URL}/api/agent/concept-pages?mode=mine&topic=<topic>&strategy=<strategy>&limit=60.
   b. Inspect the returned candidates carefully. Select 20-30 truly relevant words (skip off-topic noise or stub meanings). Never invent a wordId or a word not present in the mine response.
   c. Group the selected words into 3-4 clear Turkish thematic sections (sectionTitleTr), write a concise Turkish intro (2 short editorial paragraphs explaining linguistic/etymological patterns across the selected words), an English title/summary, 2-3 natural Turkish FAQ items, and a 1-2 sentence shareCopyTr.
   d. Call POST ${TD_BASE_URL}/api/agent/concept-pages with action="submit_draft".
5. Send me a short summary listing:
   - Draft ID, slug, titleTr, wordCount, and droppedWordIds (must be empty)
   - Why each topic was chosen
   - Direct review link: ${TD_BASE_URL}/tr/panel/konular
```

---

## Step 3 — Human-in-the-Loop Backlink Scout & Owned-Channel Distribution

Once you approve and publish a concept page in `/tr/panel/konular`, it automatically appears in:

- `https://turkce-sozluk.com/tr/konular` and `https://turkce-sozluk.com/tr/konular/{slug}`
- `https://turkce-sozluk.com/sitemap-static.xml`
- The bi-directional **"Bu kelime şu konu sözlüklerinde yer alıyor"** pills on every linked `/tr/arama/{word}` page
- `GET /api/agent/concept-pages?mode=published&limit=10` (the feed for Step 3)

### Fetch Newly Published Concept Pages

```bash
curl -s "$TD_BASE_URL/api/agent/concept-pages?mode=published&limit=10" \
  -H "Authorization: Bearer $CONCEPT_AGENT_SECRET" | jq .
```

### Lane A — Owned-Channel Distribution Pack

For every newly published concept page, have OpenBot draft posts strictly for **your own** accounts (X/Twitter, LinkedIn, Telegram/WhatsApp channel, Instagram carousel, or personal blog):

- **Hook:** Lead with a concrete linguistic insight from the page (e.g., 3 surprising word origins or forgotten Turkish plant/maritime words) rather than generic self-promotion.
- **CTA:** Link cleanly to `https://turkce-sozluk.com/tr/konular/{slug}` (one canonical link, no UTM clutter unless you explicitly want campaign tracking).

### Lane B — White-Hat Editorial Outreach Dossiers

Have OpenBot research **5 to 10 high-relevance, real editorial targets** per published concept page and save a weekly dossier (`outreach-queue-YYYY-WW.md`) for **you** to inspect and send manually:

1. **University & TÖMER Turkish learning resource pages (`.edu.tr`, `.edu`, language departments):** Pages listing free Turkish dictionaries, morphology helpers (`/tr/kelime-insa`), or common spelling guides (`/tr/sik-yapilan-yanlislar`).
2. **Topic-matched Turkish blogs, newsletters & teachers:** Writers publishing about botany, maritime culture, literature, etymology, or YKS/TYT Turkish spelling mistakes (`galat-ı meşhur` and `sık yapılan yanlışlar` have strong evergreen teacher interest).
3. **Curated GitHub `awesome-*` & Turkish NLP/language lists:** Genuine pull requests or issues pointing to the free read-only `/mcp` server or open linguistic tools.
4. **Broken-link replacement:** Educational or hobby pages linking to dead Turkish wordlists/dictionaries where a published `turkce-sozluk.com` concept page is an exact drop-in replacement.

### Hard Red Lines (Never Automate)

- **No automated posting** on Reddit, Ekşi Sözlük, Quora, blog comment sections, forums, or Wikipedia.
- **No mass cold email blasts** or scraped generic contact forms.
- **No fake personas, paid link farms, or reciprocal link schemes.**
- **Every external email or PR must be reviewed and sent by a human.**

### Copy-Paste OpenBot / OpenClaw Weekly Outreach & Distribution Prompt (Step 3)

Run this once a week (e.g., **Thursdays 10:00 Europe/Istanbul**) after you publish drafts from Step 5:

```markdown
You are the distribution and white-hat outreach scout for Turkish Dictionary (https://turkce-sozluk.com).

Strict rules:
- NEVER send emails, submit forms, open PRs, or post comments/threads automatically.
- ONLY research and produce a clean Markdown dossier for human review and manual sending.
- Focus exclusively on genuinely useful, topic-matched editorial, educational, and developer resources.

Workflow:
1. Call GET ${TD_BASE_URL}/api/agent/concept-pages?mode=published&limit=5 with Bearer ${CONCEPT_AGENT_SECRET}.
2. Identify any concept page published since the last run (or pick the newest published page).
3. Call the read-only MCP tool `get_concept_page` on https://turkce-sozluk.com/mcp with that slug to inspect its exact words, origins, and examples.
4. Produce a Markdown dossier with two sections:

   Section 1: Owned-Channel Distribution Drafts (Turkish)
   - 1 X/Twitter thread (3 short posts: linguistic hook -> 3 interesting words with origins -> canonical link)
   - 1 LinkedIn / community post (focused on the linguistic pattern + interactive morphology/dictionary link)
   - 1 short Telegram/newsletter blurb

   Section 2: White-Hat Outreach Targets (5-8 prospects max)
   For each prospect found via web search (Turkish educators, TÖMER / .edu.tr resource pages, topic-matched blogs/Substacks, GitHub awesome lists, or pages with broken Turkish dictionary links):
   - Target Name & URL
   - Why this specific page is a genuine fit for our concept page or /mcp server
   - Contact channel (public email, contact page, or GitHub repo)
   - Personalized 4-5 sentence outreach draft in natural Turkish (or English for international/GitHub targets) — helpful, concise, zero hype.

5. Present the dossier to me and wait for my approval before taking any action.
```

---

## Weekly Operating Rhythm (15 Minutes of Human Review)

| Day | Automated (OpenBot / OpenClaw) | Human Review (You) |
| --- | --- | --- |
| **Monday** | Step 5 mines 2 new concept drafts (`status: draft`) | Spend ~10 min in `/tr/panel/konular` reviewing wording/words and clicking **Publish** |
| **Thursday** | Step 3 prepares owned-channel drafts + 5–8 outreach dossiers for newly published pages | Spend ~5 min posting to your own channels and sending the best 2–3 outreach messages personally |
| **Monthly** | Review `/mcp` usage + GSC queries moving from positions 11–30 into top 10 | Feed winning themes back into Step 5's next month of concept drafts |
