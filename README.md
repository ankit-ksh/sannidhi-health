# Sannidhi Health

**AI voice check-ins that notice when someone is slipping, before it becomes a crisis.**

Sannidhi calls elders and people with mental health conditions on a schedule their doctor sets, talks with them in their own language, tracks wellbeing and changes in their voice over time, and quietly alerts family and the doctor when something changes.

Built for the Scaler × Wispr Flow hackathon *India Runs on Voice* (Healthcare and Everyday access tracks).

**Demo video:** https://www.youtube.com/watch?v=IypZ-O4ma-8

**Pitch deck (PDF):** [docs/sannidhi-deck.pdf](docs/sannidhi-deck.pdf)

## Who uses it

| Role | Who | What they do |
|---|---|---|
| **Member** | The person being cared for | Taps **"Baat karein"** (or gets a call) and just talks |
| **Care Lead** | Psychiatrist, GP, counsellor, ASHA worker | Dictates the care plan with Wispr Flow, reviews timelines and alerts |
| **Care Circle** | Family and friends | Gets gentle alerts and status at the level the member chose, and adds notes |

## Run it

### With Docker (one command, no keys needed)

```bash
docker compose up --build
```

Open **http://localhost:8080** and pick a demo person. The API is at http://localhost:8000/docs.

Without a `.env` file everything runs in **demo mode** with seeded data (Dr. Meera, Ravi, Kamla ji, and their families). To enable live voice AI, copy `.env.example` to `.env` and add your keys.

**AI setup.** Put a key in `.env` (for example `LLM_PROVIDER=openrouter` and `OPENROUTER_API_KEY=…`) and restart the API; `/api/health` then says `"mode": "live"`. Or open `/admin` in the app: there you can pick the provider and models, paste keys (stored encrypted, shown only as `…last4`) and test them. For now the admin page asks for no token, so anyone with the link can change the setup; a token check comes back in a later version. `ADMIN_TOKEN` in `.env` sets the secret saved keys are encrypted with, and `.env` stays the base the page overrides.

### Environment variables and API keys

All are optional. With none set, `docker compose up` runs in demo mode. Copy `.env.example` to `.env` to set them; never commit `.env`.

| Variable | What it does | Where to get it |
|---|---|---|
| `LLM_PROVIDER` | Language model for the live call, plan dictation, call notes and summaries: `anthropic`, `openai`, `gemini` or `openrouter`. Empty = the first provider with a key | |
| `LLM_MODEL` | Model for live calls and call notes. Empty = the provider's default (`claude-haiku-5-5`, `gpt-5-mini`, `gemini-flash-lite-latest`, `openai/gpt-5-mini`) | |
| `LLM_SUMMARY_MODEL` | Model for summaries over weeks of calls. Empty = `LLM_MODEL` | |
| `ANTHROPIC_API_KEY` | Claude models | console.anthropic.com |
| `OPENAI_API_KEY` | OpenAI models; also hearing and voice | platform.openai.com |
| `GEMINI_API_KEY` | Gemini models (free key); also hearing and voice | aistudio.google.com |
| `OPENROUTER_API_KEY` | Any model through OpenRouter | openrouter.ai |
| `WISPR_API_KEY` | Wispr Flow writes call transcripts first; Sarvam, OpenAI or Gemini follow | platform.wisprflow.ai → API Keys |
| `SARVAM_API_KEY` | Indian-language hearing and Sannidhi's voice | dashboard.sarvam.ai |
| `VOICE_PROVIDER` | Sannidhi's voice: `sarvam`, `openai` or `gemini`. Empty = the phone's or browser's own voice | |
| `VOICE_NAME`, `VOICE_MODEL` | The voice character and model, e.g. `priya` (Sarvam). Empty = default | |
| `ADMIN_TOKEN` | Secret that encrypts keys saved on the `/admin` page. Empty = a built-in one; set it on a real server | `python -c "import secrets; print(secrets.token_urlsafe(32))"` |
| `SEED_DEMO_DATA` | Load the demo people and 30 days of calls into an empty database (default `true`) | |
| `CORS_ORIGINS` | Origins allowed to call the API from a browser (default `*`) | |
| `WEB_PORT`, `HTTPS_PORT`, `API_PORT` | Docker ports (default 8080, 8443, 8000) | |
| `LAN_HOST` | This machine's address on the Wi-Fi, for the HTTPS certificate other devices see (default `localhost`) | |
| `DATABASE_URL` | Set by Docker; only needed when running the API on its own | |

One language-model key is enough for the live AI call. Hearing and voice fall back to the browser's or phone's own speech when no speech key is set.

### Without Docker (development)

Requirements: Node 20+, pnpm, and [uv](https://docs.astral.sh/uv/).

```bash
pnpm install
# terminal 1: API on :8000 (SQLite, demo data, auto-reload)
powershell -File scripts/dev-api.ps1
# terminal 2: app on :8081 (web), or scan the QR code with Expo Go
pnpm --filter app exec expo start --web
# terminal 3 (optional): HTTPS for other devices on the Wi-Fi → https://<your IP>:8443
node scripts/dev-https.mjs
```

Browsers only allow the microphone on `https://` or on `localhost`, so another laptop or phone opening `http://<your IP>:8081` gets the app but no voice. `scripts/dev-https.mjs` puts HTTPS in front of the API and the app with a self-signed certificate (made once into `.data/https`): each device shows a certificate warning on the first visit; continue past it. Expo Go needs none of this.

Tests: `cd services/api && uv run pytest`. Typecheck: `pnpm --filter app typecheck`.

## How it works

```
Expo app (web · Android · iOS) ──► Caddy ──► FastAPI ──► Postgres
                                              ▲
Member's voice ──► voice service (Pipecat) ───┘   (next build)
```

- **Alert rules** compare each member with **their own** recent normal: mood, medicines, unanswered calls, and how fast they speak. A single low call is not enough; two in a row is.
- **Who sees what:** the Care Lead sees everything for their members. Family sees only what the member chose (Alerts / Updates / Primary caregiver), and alerts never quote the member.
- **Wispr Flow** is how the team builds and how Care Leads dictate care plans; with `WISPR_API_KEY` set, it also writes the call transcripts.

More in [docs/](docs/README.md): [Round 2 scope](docs/round-2.md), [product](docs/product.md), [architecture](docs/architecture.md), [decisions](docs/decisions.md), [roadmap](docs/roadmap.md).

## Repo layout

```
apps/app          Expo app (web target for Round 2)
services/api      FastAPI + SQLAlchemy + Alembic, tests
docs/             product, architecture, decisions, roadmap
docker-compose.yml
```
