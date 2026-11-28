# Roadmap (after Round 2)

Round 2 builds one core flow ([round-2.md](round-2.md)). Everything below is planned for the **finale (13 Dec)** and after. Each phase ends with something the team can open and test.

## Finale phases (from 2 Dec, if shortlisted)

| # | Phase | What gets built | What you can test |
|---|---|---|---|
| F1 | **Real login and roles** | Logto (Google + email OTP), Care Lead signup with optional registration number, Care Circle invites, access levels, access log | Sign up, add a member, invite family, and check each person sees only what they should |
| F2 | **Consent call** | First-call consent script, recorded "haan" stored as proof, "band karo" opt-out | A new member gets the consent call first |
| F3 | **Mobile app** | Expo Go → EAS APK, member's "Baat karein" screen, push notifications, app calls over Daily WebRTC | Install the APK, get a push notification, tap it to join the call |
| F4 | **Scheduling and phone calls** | arq cron, call order (app → phone → retries), Exotel, separate baselines per channel | Dictate a plan and get a real phone call on time |
| F5 | **Deeper analysis** | openSMILE eGeMAPS, MinIO recordings with 90-day deletion, red alert → automatic call to the Care Circle | A red test call triggers the automatic call |
| F6 | **Hardening and demo** | Tests of the safety flows, 30-day demo data, accessibility pass, GCP deploy behind Caddy, backups | The full demo on the live URL and the APK |

## Later (after the hackathon)

- **Ringing like a real phone call:** iOS CallKit/PushKit, Android ConnectionService (`react-native-callkeep`). Needs a native dev build.
- **WhatsApp calling as a fallback,** between the app and phone calls:
  - Uses Meta's WhatsApp Business Calling API, which supports business-initiated calls in India.
  - The member must grant call permission. Meta allows 1 permission request a day and 2 a week, so ask during onboarding.
  - Reported cost is about $0.005/min. **Unverified**: check Meta's pricing.
  - Needs Meta Business verification and a dedicated number. Can be done through Exotel's WhatsApp calling.
  - Calls from the member to Sannidhi are free.
- **Org Admin role** for hospitals and NGOs, using the `org_id` already in the schema.
- **Phone-number login** after TRAI DLT registration.
- **Care Lead verification** automated against the NMC register.
- **More languages:** Tamil, Bengali, Marathi and others, using Sarvam or AI4Bharat models.
- **Pilot:** 500 members at one district clinic for 3 months. The metrics are in [the Activity 3 impact text](hackathon/round-1/activity-3-impact.md): call completion, medicine adherence against the 44% baseline, detection, response time, PHQ-9 change, Care Lead time.

## Deployment and cost

- **Host:** one GCP **e2-standard-2** in Mumbai running the whole Compose stack.
  - Roughly $9.70 of compute for 5 days, plus disk, IP and traffic: **about $11–12 (around ₹1,000)**.
  - An e2-standard-4 roughly doubles that.
  - The new-account **$300 / 90-day trial credit** covers it.
  - Rates come from third-party trackers; confirm in the GCP pricing calculator.
- **Not worth it:**
  - GCP's always-free e2-micro: 1 GB of RAM, US regions only.
  - Spot VMs: can be shut down mid-demo.
- **Oracle Always Free** was considered:
  - ARM VM, reportedly cut to 2 CPUs and 12 GB in June 2026.
  - Mumbai capacity is scarce, and RuPay cards can be rejected at signup.
  - Kept as a backup option only.
- **Usage-based costs:**
  - Claude, Sarvam and Wispr APIs
  - Exotel per-minute charges

  These are small at demo scale.
- **Mobile builds:** EAS free plan.
- **Backups:** Cloudflare R2's free tier.

## Team dev access (Tailscale)

1. Everyone installs Tailscale on their laptop and phone and joins the team network (the free plan covers 6 users).
2. The developer runs `docker compose up`. Teammates open the developer's Tailscale machine name in a browser, or in Expo Go.
3. Add the GCP VM to the same network to test the staging server privately.
4. Rules:
   - **Never turn on Funnel** (it makes a port public).
   - An access rule keeps dev ports team-only.
   - Avoid Expo's `--tunnel` (anyone with the link can open it).
