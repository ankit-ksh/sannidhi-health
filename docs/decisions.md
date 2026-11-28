# Decision log

Short records of each decision and why it was made. Add new ones at the bottom. A decision can be reversed later; when that happens, write a new entry rather than editing the old one.

| # | Decision | Why | Revisit when |
|---|---|---|---|
| 1 | **Idea: Sannidhi**, scheduled AI voice check-ins for elders and people with mental health conditions | Hard to copy with a plain chatbot (each member compared with their own speech over time), large unmet need, fits two tracks | — |
| 2 | **Hybrid architecture:** a fast live call, with deep analysis after the call | Keeps call latency low while still measuring changes in speech | — |
| 3 | **Wispr Flow is used where it fits:** building by voice, Care Lead dictation, Care Circle voice notes (Wispr API), and as the first-choice speech-to-text in calls | It's the hackathon sponsor; using it should be real, not token | — |
| 4 | **Sarvam only where Wispr falls short**, decided by a test on about 20 recorded Hindi phone clips. Text-to-speech is non-Wispr either way, since Wispr has none | Showing judges a measured decision beats an unexplained competitor | Test results |
| 5 | **Pauses are measured from raw audio, not transcripts** (Parselmouth, openSMILE) | Wispr removes filler words and pauses, which are the signal | — |
| 6 | **One Expo codebase** for web, Android and iOS | A team of 3 can't maintain both Next.js and React Native | If the web dashboards become too limited |
| 7 | **Plain Postgres, not Supabase** | Self-hosted Supabase is about 10 containers; Supabase's free tier pauses after 7 days and has 1 GB of storage | — |
| 8 | **Everything runs in Docker Compose,** identical locally and in production | One source of truth; managed free tiers have harmful limits (Upstash Redis's 500K commands/month would be used up by arq's polling) | — |
| 9 | **Hosting: GCP e2-standard-2 in Mumbai** (about $11–12 for 5 days, covered by the $300 trial credit) | The team chose GCP; Mumbai is close to Indian phone networks | When the trial credit runs out |
| 10 | **Login: self-hosted Logto**, Google sign-in + email OTP. Roles are kept in our own Postgres | Open source, light, runs in Compose, keeps login data in India; Logto Cloud's free plan has no RBAC | — |
| 11 | **No phone OTP yet** | Sending SMS in India requires TRAI DLT registration, which takes days | After the hackathon |
| 12 | **Org Admin role dropped**; anyone can sign up as a Care Lead. `org_id` is kept in the schema | Added friction without adding much value | When hospitals or NGOs sign up |
| 13 | **Consent call before any check-in**, plus optional Care Lead verification (medical registration number) | Replaces the trust the Org Admin used to provide; stops misuse to harass people | — |
| 14 | **Care Circle access levels chosen by the member** (Alerts / Updates / Primary caregiver), default low | Members stop being honest if family reads everything | — |
| 15 | **App call first, then phone call** | App calls are free, have clearer audio and can't be impersonated | — |
| 16 | **WhatsApp calling deferred** | Needs Meta Business verification and a call-permission flow; not needed for the demo | After the finale |
| 17 | **Team dev access through Tailscale**; Expo's public `--tunnel` and Tailscale Funnel are never used | A private network between team devices only; the free plan covers 6 users | — |
| 18 | **Round 2 = Sannidhi, one core flow only** (the in-app call → scoring → dashboard and alert) | The brief asks for "one core flow end to end, not a full product"; about 2 days left | — |
| 19 | **Round 2 uses a WebSocket for call audio** instead of Daily or WebRTC | No API key needed, and works reliably in Docker | When the mobile app is built |
| 20 | **Demo mode with no keys** (browser speech recognition and voice, scripted flow, rule-based scoring) | Submission rule: the repo must start without secret keys | — |
| 21 | **Role names: Member, Care Lead, Care Circle** | Neutral, respectful, and not limited to doctors and families | — |
| 22 | **Round 2 styling uses plain React Native StyleSheet with shared tokens** (`apps/app/src/lib/theme.ts`), not NativeWind; no Turborepo yet | Less setup and fewer moving parts with 2 days left; with only one JS package, Turborepo adds nothing yet | After Round 2, if the UI grows |
| 23 | **Caddy serves the web build and proxies `/api`** in Compose | Same origin means no CORS or URL config, and the same server later handles HTTPS on GCP | — |
| 24 | **Round 2 call = browser speech + turn-by-turn HTTP**, with the conversation run by the API (scripted, no key). Replaces #19 for Round 2; Pipecat and the WebSocket arrive with phone calls | No audio streaming server to build or keep up in 2 days; the same conversation engine serves the phone path later | Phone calls (finale) |
| 25 | **Design system in its own package, `@sannidhi/ui`** (tokens, components, AppShell), consumed by the app. Supersedes where #22 put the tokens | One change shows up on every screen and platform; screens stop repeating styles | — |
| 26 | **One app shell for signed-in screens:** sidebar on wide screens, top bar and tabs on phones; navigation per role. Members get a single screen with no navigation | A standard dashboard for Care Leads and families without making the elder's screen any harder | — |
| 27 | **Every server call goes through `lib/queries.ts`** (keys, fetchers, what to refresh after a change) | Keeps cache keys consistent and stops screens from building URLs | — |
