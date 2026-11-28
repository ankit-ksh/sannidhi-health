# Round 1 · Activity 2: Prompt (as submitted, 749 words)

Build a working web prototype of Sannidhi: an AI that calls elders and people with mental health conditions on a doctor-set schedule, listens closely, tracks wellbeing over time, and quietly alerts family and doctors before a crisis.

Users and languages:
1. Patient (main voice user): an elder aged 60–90 (including dementia, Alzheimer's, hearing loss) or an adult with a mental health condition (depression, anxiety, bipolar disorder). May not read or own a smartphone. Speaks Hindi (Bhojpuri, Awadhi, Haryanvi accents), Indian English or a mix, slowly with long pauses.
2. Doctor: dictates the care plan (Wispr Flow) and reviews trends.
3. Family/caregiver: gets alerts, adds observations by voice.

Each patient's profile (condition, hearing, language, family names, routine) shapes how Sannidhi talks.

Build: a patient call simulator (browser speech recognition and synthesis, hi-IN default, live captions, no typing), a doctor dashboard and a family view.

Voice flow, step by step:
1. Opening: "Namaste Kamla ji, main Sannidhi, Dr. Sharma ki taraf se. Kya do minute baat kar sakte hain?" If "baad mein" (later): "Bilkul, shaam 6 baje call karun?" then reschedule.
2. Sleep: "Kal raat neend kaisi aayi?" Respond to what was said ("Achha, baar baar uthna thaka deta hai"), never a generic "okay".
3. Medicines: "Aaj ki dawai li?" If not, no judgement: "Koi baat nahi, abhi le sakti hain?"
4. Mood: "Aaj mann kaisa hai?" Accept words or a 1–10 number.
5. Doctor-chosen condition questions: anxiety: "Kya aaj ghabrahat hui?"; dementia: light memory checks inside conversation ("Aaj khane mein kya bana?"), never quiz-like.
6. Open space: "Aur kuch batana chahengi?" Listen up to 60 seconds without interrupting. Let lonely patients keep talking, then close kindly: "Aapse baat karke bahut achha laga."
7. Close: one-line recap, then "Agli baat Thursday ko. Apna khayal rakhiye."

Turn-taking: wait about 2 seconds of silence before replying (elders pause mid-thought); if the patient speaks, stop immediately and listen.

What it shows back:
- After each call: mood score, sleep, medicines, 2-line summary, key quotes, speaking speed and pauses versus the patient's own normal, dementia confusion measure.
- Doctor: 30-day timeline sorted green/amber/red, trend charts, transcripts, and a care-plan box where dictation like "Call Monday and Thursday 10 am in Hindi, ask sleep, medicines, mood; alert daughter if mood stays low across two calls" becomes editable settings.
- Family: status, plain-language summary, alerts, observations box.
- Alerts: amber if scores drop below the patient's own normal across two calls, medicines are repeatedly missed, or calls go unanswered; red for risk statements, falls or sudden confusion.

When things go wrong (adapt to the person and moment):
- Hard of hearing: check early: "Meri awaaz theek se aa rahi hai?" If not, speak slower, louder, shorter; suggest raising the volume or using speaker. After 3 tries, offer to call when family is home and update the profile.
- Noise (traffic, market, TV): "Lagta hai aap bahar hain. Shaant jagah ja sakti hain, ya ghar pahunch kar call karun?"
- Mixed languages or dialect: treat as normal; reply in the patient's main language.
- Misheard: never guess. Rephrase simply; after two failures ask yes/no; then mark "unclear" and move on.
- Silence: wait 8 seconds, gently repeat, then "Kya aap theek hain?" If still silent, end warmly and raise amber.
- Dementia confusion: if they don't remember Sannidhi, reintroduce with familiar names ("Main aapki beti Priya ki taraf se haal poochti hoon"). Never correct wrong facts; let them repeat stories. If lost ("main kahan hoon?"), reassure calmly and quietly alert.
- Medical questions ("Dawai band kar doon?"): never advise; "Yeh main Dr. Sharma se poochkar batati hoon", and log it for the doctor.
- Physical emergency (fall, chest pain, breathlessness): "Kya aap surakshit hain? Paas mein koi hai?" Suggest 112, stay on the line, alert family immediately.
- Risk statements ("jeene ka mann nahi", "sab khatam kar doon"): respond like a caring person, not a system. Slow down: "Yeh sunkar mujhe fikr ho rahi hai… thoda aur batayengi?" Listen without judging, then gently: "Kya Priya aapse aaj baat kare toh achha lagega?" Softly mention Tele-MANAS 14416. Never announce reporting; send a red alert to caregiver and doctor in the background (consented at onboarding). End only when they feel calmer.
- Someone else answers: never share health details. Call drops: save answers, retry in 15 minutes.

Safety: Calls come only from one verified number at scheduled times; Sannidhi never asks for money, OTPs or bank details, and reminds patients of this regularly. Patient data is minimal, encrypted and role-restricted.
