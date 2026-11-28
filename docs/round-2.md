# Round 2: what we're building now

**Deadline: 30 Nov 2026, 11:59 pm IST. One submission per team, and it can only be made once.**
Internal target: submit by **9 pm on 30 Nov**.

## The brief, from the dashboard

> Build a working voice-first prototype for India. One core flow that works end to end. Not a full product.
> The main task in your product is done by speaking. Pick a theme; extend your Round 1 idea or start a new one.

We're **extending our Round 1 idea (Sannidhi)**. Our themes are Healthcare access and Everyday access for all.

## What we submit

| # | Item | Requirement | Owner |
|---|---|---|---|
| 1 | Code on GitHub | **Public, and starts without any secret keys.** The judges likely run `docker compose up` | |
| 2 | YouTube demo | Public or unlisted, **up to 3 minutes**, showing the product working | |
| 3 | Pitch deck (PDF) | The problem, the users, what the product depends on, the launch plan | |
| 4 | Live link | Optional, a small bonus if it works | |

## The one core flow

```mermaid
sequenceDiagram
    actor CL as Care Lead (Dr. Kulkarni)
    actor M as Member (Ravi)
    participant S as Sannidhi
    actor CC as Care Circle (Sunita)
    CL->>S: Dictates the care plan with Wispr Flow
    S-->>CL: Plan becomes editable settings
    M->>S: Taps "Baat karein" and talks in Hindi
    S-->>M: Warm voice check-in (sleep, medicines, mood, open space)
    S->>S: Scores the call, compares with Ravi's own baseline
    S-->>CL: Timeline updates, shows amber
    S-->>CC: "Ravi has had a hard week. Please call him."
```

**Demo story (3-minute video):**
1. 0:00–0:20: the problem, in a couple of numbers.
2. 0:20–0:50: the Care Lead dictates the plan with Wispr Flow.
3. 0:50–2:00: the live Hindi call, including one human moment (low mood, handled warmly).
4. 2:00–2:40: the dashboard turns amber and the Care Circle alert arrives.
5. 2:40–3:00: a quick clip of the team building by voice with Wispr Flow.

## In scope

| Area | Round 2 version |
|---|---|
| App | **Expo app, web target only**, served by Docker Compose. Screens for Member, Care Lead and Care Circle, inside one app shell (sidebar on wide screens, top bar and tabs on phones) built from the `@sannidhi/ui` design system |
| Login | **No real login.** Three seeded demo users and a role switcher |
| Voice call | **In the browser:** Web Speech recognition (hi-IN) and a Hindi voice; each answer goes to the API as text (`/api/calls/{id}/turn`). Only the member's answers are recorded, as 16 kHz WAV, for the speech measures. Typed answers where the browser can't listen. Pipecat comes with phone calls |
| Speech pipeline (with keys) | Speech-to-text: Wispr Flow API or Sarvam (whichever wins a quick test) · conversation: Claude Haiku 5.5 · text-to-speech: Sarvam Bulbul |
| **Demo mode (no keys)** | Browser's built-in Hindi speech recognition and voice, a scripted conversation, rule-based scoring. **`docker compose up` always works** |
| After the call | Claude Sonnet 5.5 scoring (mood, sleep, medicines, risk, summary), with a rule-based fallback · Parselmouth pace and pause measures against the member's own baseline |
| Timeline and alerts | Green/amber/red rules, Care Lead timeline and chart, Care Circle alert inside the app |
| Care plan | Dictation box (Wispr Flow) → Claude turns it into editable settings |
| Data | Postgres, seeded with 30 days of history for Ravi and Kamla ji. Recordings kept in a local Docker volume |
| Docs | README: one-command start, list of environment variables, demo-mode explanation |

## Out of scope for Round 2 (see the [roadmap](roadmap.md))

- Phone calls (Exotel), scheduled calls, retries
- Logto login, invites, consent call, verification
- MinIO, openSMILE, Redis/arq
- Native mobile builds, push notifications, Expo Go
- Tailscale team access
- WhatsApp anything

## Compose services for Round 2

```
web (static Expo web build) · api (FastAPI, also runs the call conversation) · postgres
```

## Timeline

| When | Work | What you can test |
|---|---|---|
| 28 Nov (night) | Skeleton: monorepo, Compose, seeded data, every screen with sample data | `docker compose up` → open `localhost` and click through all three roles |
| 29 Nov | The voice check-in (real mode and demo mode), with the call flow from the [Activity 2 prompt](hackathon/round-1/activity-2-prompt.md) | Talk to Sannidhi in Hindi in the browser |
| 30 Nov, morning | Scoring, Parselmouth, timeline, alerts, plan dictation | Finish a call and watch the dashboard and alert update |
| 30 Nov, afternoon | README, test a fresh clone with no keys, GCP deploy (bonus), deck, video | Full rehearsal |
| **30 Nov, 9 pm** | **Submit** | |

Record Wispr Flow being used during development from day one, for the video.

## Pre-submit checklist

- [ ] A fresh `git clone` followed by `docker compose up` works with **no `.env`** (demo mode)
- [ ] With `.env` filled in, the real voice mode works
- [ ] No secrets in the repo or its git history; `.env.example` lists every variable
- [ ] The README covers what it is, the one-command start, demo mode vs real mode, the environment variables, and the architecture
- [ ] Video is 3 minutes or less, shows the live voice interaction, and is uploaded as public or unlisted
- [ ] Deck PDF covers the problem, users, what the product depends on, and the launch plan
- [ ] Repo is public
- [ ] Live link works (bonus)

## Open questions: FAQ answers still to read on the dashboard

- [ ] Is there a specific Docker Compose template?
- [ ] Must working API keys be provided, or is listing env vars in the README enough?
- [ ] What is the minimum a prototype must do? Must voice work in real time? Accuracy, language or accent expectations?
- [ ] Is any language or tech stack required or restricted?
- [ ] How long must the deployed link stay live? Can it sit behind a login?
- [ ] How long must the repo stay public? Must the video show a live voice interaction?

## Keys to get now

Anthropic, Sarvam, and the Wispr Flow API. Only demo mode works without them.
