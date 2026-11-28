# Architecture and tech stack (target)

This is the **full target system**. For what Round 2 builds, see [round-2.md](round-2.md). Items marked *(R2)* are part of Round 2.

## Overview

```
                     ┌──────────── GCP VM (Mumbai) · docker compose ─────────────┐
 Expo app            │  caddy (HTTPS) ─┬─ web     static Expo web build   (R2)   │
  · web browser  ────┼─────────────────┼─ api     FastAPI                 (R2)   │
  · Android          │                 ├─ logto   sign-in                        │
  · iOS              │                 ├─ voice   Pipecat live calls      (R2) ◄─┼── Exotel ◄── Member's phone
                     │                 └─ worker  scheduler + analysis           │
                     │  postgres (R2) · redis · minio                            │
                     └───────────────────────────────────────────────────────────┘
```

- **One Expo app** serves every role on web, Android and iOS. The role decides which screens appear after login.
- **Members don't need the app.** Sannidhi calls them. If they do have it, calls ring in the app first.
- **One server** runs the whole Compose stack. It's the same Compose file locally and in production.

## The care loop

```mermaid
flowchart TD
    A[Care Lead adds member + Care Circle] --> B[Consent call: member says haan]
    B --> C[Care Lead dictates plan by voice · Wispr Flow]
    C --> D[Scheduled call]
    D --> E[After-call analysis]
    E --> F{Compare with member's own baseline}
    F -->|green| G[Timeline only]
    F -->|amber| H[Care Circle alerted]
    F -->|red| I[Push + automatic call to Care Circle + Care Lead]
    G & H & I --> J[Care Lead reviews, adjusts plan]
    J --> D
```

## Live call (realtime)

```mermaid
flowchart LR
    P[Member: app or phone] --> T[Transport: WebSocket/WebRTC or Exotel stream]
    T --> V[Silero VAD · turn-taking]
    V --> S[Speech-to-text: Wispr API or Sarvam]
    S --> L[Claude Haiku 5.5: next reply]
    L --> TT[Text-to-speech: Sarvam Bulbul]
    TT --> P
    T -.-> R[(Recording)]
```

- **Turn-taking:** Sannidhi waits about 2 seconds of silence before replying, and stops immediately if the member starts speaking.
- **One bot for every channel:** only the transport changes. Transports:
  - WebSocket *(R2)*
  - Daily WebRTC (app, later)
  - Exotel media stream (phone)

## After the call

```mermaid
flowchart TD
    R[(Recording)] --> PM[Parselmouth + openSMILE eGeMAPS: pace, pauses, pitch, jitter]
    TR[Transcript] --> SO[Claude Sonnet 5.5: PHQ/GAD-style scores, sleep, meds, risk, summary]
    PM --> B[Compare with own baseline, per channel]
    SO --> B
    B --> RULES{Alert rules}
    RULES --> GREEN[Green] & AMBER[Amber] & RED[Red]
```

- **Parselmouth** is a Python wrapper around Praat, standard phonetics software. **openSMILE** extracts the eGeMAPS set of 88 standard voice measures. Neither one is realtime; both run on the recording after the call.
- **Separate baselines per channel** (app, phone): the same voice sounds different over each, and mixing them would raise false alerts.
- **Why not take voice measures from the transcript:** Wispr Flow removes "um"s and pauses, but in mental health the pauses are the signal. They're measured from the raw audio instead.

### Alert rules (initial)

- **Amber:**
  - Scores below the member's own normal across 2 calls
  - Medicines repeatedly missed
  - Calls unanswered
  - Speech markers drifting from baseline
- **Red:**
  - A risk statement
  - A fall or physical emergency
  - Sudden confusion

## Call order (target)

```
Scheduled time
1. App call     if the member has the app on a recently active phone
     └─ no answer within ~60 s, or no app
2. Phone call   Exotel
     └─ busy / unreachable / no answer
3. Retry after 15 min, up to 2 times → still missed: amber alert to the Care Circle
```

- The member can tap **"Baat karein"** any time, or call the Sannidhi number back.
- The order can be changed per member (some elders always answer the normal phone).
- WhatsApp calling is deferred; see the [roadmap](roadmap.md).

## Tech stack

### Frontend: one Expo app

| Purpose | Technology |
|---|---|
| Framework | **Expo** (React Native) + **expo-router**, TypeScript *(R2: web target)* |
| UI | **NativeWind** (Tailwind) + **react-native-reusables** (shadcn-style) |
| Data | **TanStack Query** + API client generated from OpenAPI (`openapi-typescript`) |
| Charts | **Recharts** via Expo DOM components (`'use dom'`) |
| Login | **Logto React Native SDK** |
| In-app calls | **Pipecat client SDK** (JavaScript and React Native) |
| Push | **expo-notifications** + Expo Push |
| Voice notes | Wispr Flow API (WebSocket) for Care Circle notes; Care Leads use the Flow app |
| Builds | **EAS Build** (APK and IPA), `expo export --platform web` |

### Backend (Python 3.12, `uv`)

| Service | Technology | Job |
|---|---|---|
| **api** *(R2)* | FastAPI, Pydantic, SQLAlchemy, Alembic | Members, plans, roles, consent, access log, alerts, WebSocket live updates, Logto token checks |
| **voice** *(R2)* | Pipecat, Silero VAD | Live calls on all transports |
| ↳ speech-to-text | **Wispr Flow API** (first choice) / **Sarvam** (fallback, decided by a test) | |
| ↳ conversation | **Claude Haiku 5.5** (`claude-haiku-5-5`) | |
| ↳ text-to-speech | **Sarvam Bulbul** (or AI4Bharat open-source voices) | |
| **worker** | **arq** (Redis) | Call scheduling, call order and retries, post-call jobs |
| ↳ analysis | Parselmouth *(R2)*, openSMILE, **Claude Sonnet 5.5** (`claude-sonnet-5-5`) *(R2)* | |
| **logto** | Logto, self-hosted | Google sign-in + email OTP |

### Data and infrastructure

| Purpose | Technology |
|---|---|
| Database | **PostgreSQL 16** *(R2)*: separate databases for the app and Logto |
| Queue, cache, pub/sub | **Redis 7** |
| Recordings | **MinIO** (S3-compatible), deleted after 90 days *(R2: local volume)* |
| HTTPS and routing | **Caddy** |
| Hosting | **GCP e2-standard-2, Mumbai** |
| Phone calls | **Exotel** (or Plivo) |
| App-call transport | **Daily** WebRTC *(R2: WebSocket)* |
| Alerts | Expo Push, email (SMTP), automatic phone call on red |
| Backups | Nightly `pg_dump` to Cloudflare R2 |
| Team dev access | **Tailscale** (private network, never Funnel) |

### Repo and tooling

| Purpose | Technology |
|---|---|
| Monorepo | **pnpm** workspaces + **Turborepo** |
| Layout | `apps/app` · `packages/api-client` · `services/{api,voice,worker}` · `infra/` · `docker-compose.yml` |
| Quality | ESLint + Prettier, Ruff + Pytest |
| CI | GitHub Actions: lint, tests, multi-architecture Docker images pushed to GHCR |
| Building by voice | **Wispr Flow** dictating into Claude Code, Cursor and the terminal |

## Engineering principles (light)

- Build complete working pieces in short phases. There's something to test at the end of every phase.
- FastAPI's OpenAPI schema is the single API contract, and the TypeScript client is generated from it.
- Configuration comes from environment variables only. `.env.example` is committed; secrets never are.
- Alembic migrations from day one.
- **Tests only where mistakes are costly:**
  - Alert rules
  - Permissions and access levels
  - Scheduling and fallback
  - Safety flows
- CI runs lint and tests on every push. Commit small changes straight to `main`, with branches for risky work.
- Readable logs carrying a call ID.
- **Provider interfaces** (`transcribe_stream()`, `speak()`, `score_call()`) so speech-to-text, text-to-speech and LLM providers can be swapped by configuration. This is also what makes the no-key demo mode possible.
