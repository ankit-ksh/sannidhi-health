# Sannidhi: product

> **Sannidhi** (सान्निध्य, "being near"): an AI that calls elders and people with mental health conditions on a schedule their doctor sets, listens closely, tracks wellbeing over time, and quietly alerts family and doctors before a crisis.

Hackathon tracks: **Healthcare** and **Everyday access** (Scaler × Wispr Flow, "India Runs on Voice").

## The problem

These figures are sourced in [the Activity 3 impact text](hackathon/round-1/activity-3-impact.md).

- India has 14.9 crore people aged 60+. 8.3% screen positive for probable depression, but only 0.8% report a diagnosis.
- 10.6% of adults have a mental health condition, and the treatment gap is 84.5%.
- There are about 0.75 psychiatrists per lakh people. Follow-up between visits barely exists.
- About 44% of Indian psychiatric patients don't take medicines as prescribed.
- Families who live away hear "main theek hoon" ("I'm fine") on the phone, and decline is noticed only after a crisis.

## What makes it different from a chatbot

1. **It calls them.** Members don't open an app or type anything. Any phone works, in their own language.
2. **It notices change over time.** Each member's voice (pace, pauses, pitch) and answers are compared with their own normal, not with a population average.
3. **It closes the loop.** The right person (a family member or the doctor) is told at the right level of detail, and the doctor stays in charge of care.

## Roles

| Role | Who | Uses | Does |
|---|---|---|---|
| **Member** | The person being cared for | A phone call or the in-app call. The app has one screen: **"Baat karein"** (talk now), the next call time, and a stop-calls switch | Just talks |
| **Care Lead** | A psychiatrist, GP, counsellor, psychologist, ASHA worker or NGO staff member | The Expo app on web or mobile | Sets the care plan by voice (Wispr Flow), reviews timelines, acts on red alerts |
| **Care Circle** | Family, friends, neighbours, paid caretakers | The Expo app | Gets status and alerts, and adds voice observations |

- **Org Admin was dropped** because it added friction without adding much value. The data model keeps an `org_id`, and every Care Lead gets an automatically created one-person org, so hospitals and NGOs can be added later without a migration. See [decisions](decisions.md).
- Code enum values: `member`, `care_lead`, `care_circle` (plus `org_admin` later).

### Example 1: mental health

**Ravi, 34, Pune, being treated for depression; lives alone.**
- **Care Lead:** his psychiatrist, Dr. Meera Kulkarni.
- **Care Circle:** his mother Sunita in Lucknow (**Alerts** level) and his friend Arjun in Pune.

1. Dr. Kulkarni dictates: *"Call Monday and Thursday 8 pm in Hindi, ask sleep, medicines, mood; alert his mother if mood stays low across two calls."*
2. **Monday:** he sleeps 4 hours, has missed medicines twice, and says "theek hi hoon" ("I'm alright"). He's speaking 20% slower than his normal. The result is **amber**.
3. **Thursday:** his mood is low again, two calls in a row, so **his mother is alerted** and calls him that evening.
4. Dr. Kulkarni sees the dip on her dashboard and moves his appointment earlier.
5. If he ever says *"jeene ka mann nahi karta"* ("I don't feel like living"), Sannidhi responds warmly, mentions Tele-MANAS 14416, and sends a **red** alert in the background.

### Example 2: an elder with dementia

**Kamla ji, 78, early dementia, hard of hearing.**
- **Care Lead:** her geriatrician.
- **Care Circle:** her daughter Priya in Bengaluru (**Primary caregiver** and nominated representative) and her neighbour.
- On calls, Sannidhi checks whether she can hear clearly, speaks slower and louder, reintroduces itself using Priya's name if she's confused, and never corrects her.

## Who sees what

### Care Lead
- **What they see:** the full clinical picture (scores, trends, transcripts), but only for members who consented to *that* Care Lead.
- **Verification:**
  - Doctors give their registration number, checked against the National Medical Commission register, and get a "Verified" badge.
  - Psychologists (RCI number) and other professionals upload proof, which is checked manually.
  - Unverified Care Leads are allowed, but members must give consent on the first call.
  - **Never collect Aadhaar.**
- **Access log:** every time someone opens a transcript or recording, it's recorded.

### Care Circle: access levels the member chooses

| Level | Sees | Default for |
|---|---|---|
| **Alerts** | Status (green/amber/red, shown with an icon and a word as well as colour), alerts, and adding observations | Adults with mental health conditions |
| **Updates** | Plus a weekly plain-language summary and trends | Close family, if the member agrees |
| **Primary caregiver** | Plus transcripts and changing call times | Dementia care; the nominated representative under the Mental Healthcare Act 2017 |

**Why the default is low:** if Ravi knows his mother reads his transcripts, he'll only say "theek hoon" on calls, and the product stops working.

**Red alerts reach the whole Care Circle, without quotes:** *"Ravi needs support today. Please call him."*

## Consent and safety

- **The first call is a consent call:** *"Dr. Kulkarni ne aapko Sannidhi mein joda hai… Kya aap haan kehte hain?"* ("Dr. Kulkarni has added you to Sannidhi… Do you agree?") The recorded yes is stored as proof. With no consent, there are no further calls. Saying "band karo" ("stop") on any call opts the member out.
- **Risk statements:** Sannidhi responds like a caring person, slows down and listens, gently offers family and Tele-MANAS 14416, and **never announces reporting**. The red alert goes out in the background (consented at onboarding).
- **Physical emergency:** "Kya aap surakshit hain?" ("Are you safe?") Sannidhi suggests 112, stays on the line, and alerts family immediately.
- **Medical questions:** Sannidhi never gives advice ("I'll ask Dr. Sharma"), and logs the question for the Care Lead.
- **Anti-impersonation:** calls come only from one verified number or the app, at scheduled times. Sannidhi **never asks for money, OTPs or bank details**, and reminds members of this regularly.
- **Data:**
  - Minimal, encrypted, and restricted by role (in line with the DPDP Act).
  - Recordings are auto-deleted after 90 days; scores and summaries are kept.
  - Login data stays on our own server (self-hosted Logto).
- **Never fully automated:** unclear answers are marked "unclear", every possible risk statement goes to a human, and the Care Lead is in charge.

The full call script and edge cases (hearing, noise, dementia, silence, someone else answering) are in [Activity 2 prompt](hackathon/round-1/activity-2-prompt.md).

## UX principles

- **Elders first:** text 18 pt or larger, high contrast, one main action per screen, plain Hindi or English.
- **Status never relies on colour alone:** colour, icon and word together.
- Every screen has loading, empty and error states.
- The Care Lead dashboard can be scanned in 5 seconds: whoever needs attention is listed first.
- The dictation box is prominent, because that's where Wispr Flow is used.
- Accessibility labels on every control.
