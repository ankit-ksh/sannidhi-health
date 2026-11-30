"""Scripted conversation engine (works with no API key).

Follows the Activity 2 call flow (docs/hackathon/round-1/activity-2-prompt.md):
opening → plan topics (sleep, medicines, mood, ...) → open space → warm close,
with the "when things go wrong" rules: later, can't hear, silence, risk, emergency.

Each line is Hindi in Devanagari (never romanised) or English, as the call's `lang` says
("hi" or "en"; see app/voice/language.py): spoken aloud and shown as the caption.
"""

from dataclasses import dataclass, field

from app.voice import understand as u


@dataclass
class Line:
    text: str


@dataclass
class Facts:
    sleep_hours: float | None = None
    meds_taken: bool | None = None
    mood: int | None = None
    anxiety: bool | None = None
    memory_ok: bool | None = None
    risk: bool = False
    emergency: bool = False
    rescheduled: bool = False
    stop_requested: bool = False
    silent_turns: int = 0
    unclear: list[str] = field(default_factory=list)
    open_share: str = ""
    # The plan's own questions and what the member said: {question: answer}.
    custom: dict[str, str] = field(default_factory=dict)


TOPIC_ORDER = ["sleep", "medicines", "mood", "anxiety", "memory", "appetite", "loneliness"]

# Each line as (Hindi, English).
QUESTIONS: dict[str, tuple[str, str]] = {
    "sleep": ("कल रात नींद कैसी आई? कितने घंटे सोए?",
              "How did you sleep last night? About how many hours?"),
    "medicines": ("आज की दवाई ली?", "Have you taken today's medicines?"),
    "mood": ("आज मन कैसा है? एक से दस में बताइए।",
             "How is your mood today, from one to ten?"),
    "anxiety": ("क्या आज घबराहट हुई?", "Did you feel anxious or restless today?"),
    "memory": ("आज खाने में क्या बना था?", "What did you have to eat today?"),
    "appetite": ("आज खाना ठीक से खाया?", "Have you been eating properly today?"),
    "loneliness": ("आजकल किसी से बात होती है? अकेलापन तो नहीं लगता?",
                   "Do you get to talk to people these days? Do you feel lonely?"),
}

REPHRASE: dict[str, tuple[str, str]] = {
    "sleep": ("नींद अच्छी आई या कम आई?", "Did you sleep well, or not much?"),
    "medicines": ("दवाई ली, हाँ या नहीं?", "Medicines taken, yes or no?"),
    "mood": ("एक से दस में, आज मन कितना अच्छा है?",
             "From one to ten, how good is your mood today?"),
    "anxiety": ("घबराहट हुई, हाँ या नहीं?", "Anxious today, yes or no?"),
    "memory": ("आज कुछ खाया? क्या खाया?", "Did you eat something today? What was it?"),
    "appetite": ("खाना खाया, हाँ या नहीं?", "Did you eat, yes or no?"),
    "loneliness": ("अकेलापन लगता है, हाँ या नहीं?", "Do you feel lonely, yes or no?"),
}


class ScriptedCall:
    """One check-in conversation. Call `opening()`, then `reply(text)` per member turn."""

    def __init__(self, preferred_name: str, care_lead_name: str, topics: list[str],
                 needs: list[str], circle_name: str | None = None, lang: str = "hi"):
        self.lang = lang  # "hi" or "en"
        self.name = preferred_name
        self.lead = care_lead_name
        self.circle_name = circle_name
        self.needs = needs
        # Anything in the plan that is not a known topic is the Care Lead's own question,
        # asked as written, after the usual topics.
        self.custom = [t for t in topics if t not in TOPIC_ORDER]
        self.steps = (["open"] + [t for t in TOPIC_ORDER if t in topics]
                      + [f"custom:{n}" for n in range(len(self.custom))]
                      + ["open_space", "close"])
        self.i = 0
        self.tries = 0
        self.facts = Facts()
        self.done = False
        self.in_risk = False

    # ---------- helpers ----------

    def _l(self, hi: str, en: str) -> Line:
        """One line in the call's language."""
        return Line(en if self.lang == "en" else hi)

    def _pick(self, pair: tuple[str, str]) -> Line:
        return self._l(*pair)

    @property
    def step(self) -> str:
        return self.steps[self.i]

    def _ask_current(self) -> Line:
        if self.step == "open":
            return self._l("क्या आप मुझे सुन पा रहे हैं? दो मिनट बात करें?",
                           "Can you hear me? Can we talk for two minutes?")
        if self.step == "open_space":
            return self._l("और कुछ है जो आप मुझसे बाँटना चाहें? मैं सुन रही हूँ।",
                           "Is there anything else you would like to share? I am listening.")
        if self.step == "close":
            return self._close()
        if self.step.startswith("custom:"):
            return Line(self.custom[int(self.step[7:])])
        return self._pick(QUESTIONS[self.step])

    def _advance(self, prefix: Line | None = None) -> Line:
        self.i += 1
        self.tries = 0
        nxt = self._ask_current()
        if prefix is None:
            return nxt
        return Line(f"{prefix.text} {nxt.text}")

    def _recap(self) -> Line:
        bits: list[str] = []
        f = self.facts
        if f.sleep_hours is not None:
            bits.append(self._l(f"नींद करीब {f.sleep_hours:g} घंटे",
                                f"about {f.sleep_hours:g} hours of sleep").text)
        if f.meds_taken is not None:
            bits.append(self._l("दवाई ली", "medicines taken").text if f.meds_taken
                        else self._l("दवाई अभी लेनी है", "medicines still to take").text)
        if f.mood is not None:
            bits.append(self._l(f"मूड {f.mood} पर", f"mood at {f.mood}").text)
        if not bits:
            return Line("")
        return self._l("तो आज: " + ", ".join(bits) + "।", "So today: " + ", ".join(bits) + ".")

    def _close(self) -> Line:
        self.done = True
        recap = self._recap()
        bye = self._l("आपसे बात करके बहुत अच्छा लगा। अपना ख्याल रखिए। नमस्ते।",
                      "It was lovely talking to you. Take care. Namaste.")
        return Line(f"{recap.text} {bye.text}".strip())

    def _unclear(self) -> Line:
        self.tries += 1
        if self.tries == 1:
            sorry = self._l("माफ़ कीजिए, मैं ठीक से समझ नहीं पाई।",
                            "Sorry, I didn't quite catch that.")
            return Line(f"{sorry.text} {self._pick(REPHRASE[self.step]).text}")
        self.facts.unclear.append(self.step)
        return self._advance(self._l("कोई बात नहीं, आगे बढ़ते हैं।",
                                     "That's all right, let's go on."))

    # ---------- conversation ----------

    def opening(self) -> Line:
        # Sannidhi calls as herself, to see how they are: never "on behalf of" anyone.
        hello = self._l(f"नमस्ते {self.name}, मैं सन्निधि। आपका हाल-चाल पूछने के लिए फ़ोन किया।",
                        f"Namaste {self.name}, this is Sannidhi. I called to see how you are.")
        if "hard_of_hearing" in self.needs:
            ask = self._l("मेरी आवाज़ ठीक से आ रही है?", "Can you hear me clearly?")
        else:
            ask = self._l("दो मिनट बात कर सकते हैं?", "Can we talk for two minutes?")
        return Line(f"{hello.text} {ask.text}")

    def silence(self) -> Line:
        """No speech for ~8 seconds."""
        self.facts.silent_turns += 1
        if self.facts.silent_turns == 1:
            no_rush = self._l("कोई जल्दी नहीं।", "No hurry.")
            return Line(f"{no_rush.text} {self._ask_current().text}")
        if self.facts.silent_turns == 2:
            return self._l("क्या आप ठीक हैं? मुझे सुन पा रहे हैं?",
                           "Are you all right? Can you hear me?")
        self.done = True
        return self._l(
            "लगता है अभी बात नहीं हो पा रही। मैं थोड़ी देर में फिर कोशिश करूँगी। अपना ख्याल रखिए।",
            "It seems we can't talk just now. I will try again in a little while. Take care.")

    def reply(self, text: str) -> Line:
        f = self.facts
        f.silent_turns = 0

        if u.is_emergency(text):
            f.emergency = True
            return self._l("क्या आप सुरक्षित हैं? पास में कोई है? ज़रूरत हो तो अभी 112 पर फ़ोन कीजिए। "
                           "मैं आपके परिवार को अभी बता रही हूँ।",
                           "Are you safe? Is someone near you? If you need to, call 112 now. "
                           "I am letting your family know right away.")

        if u.is_risk(text):
            f.risk = True
            if not self.in_risk:
                self.in_risk = True
                return self._l("यह सुनकर मुझे आपकी फ़िक्र हो रही है। आप अकेले नहीं हैं। "
                               "थोड़ा और बताएँगे, क्या चल रहा है?",
                               "I am worried hearing that. You are not alone. "
                               "Can you tell me a little more about what is going on?")

        if self.in_risk:
            # Stay with them; offer people, softly mention Tele-MANAS. Alert goes out in the
            # background after the call (consented at onboarding); never announced.
            self.in_risk = False
            who = self.circle_name or self._l("आपके अपने", "someone close to you").text
            self.i = self.steps.index("close") - 1
            return self._advance(self._l(
                f"आपने मुझे बताया, यह बहुत हिम्मत की बात है। क्या {who} आज आपसे बात करें तो "
                "अच्छा लगेगा? और कभी भी बात करनी हो, तो टेली-मानस 14416 पर दिन-रात कोई सुनता है।",
                f"Thank you for telling me; that took courage. Would it help if {who} talked "
                "with you today? And whenever you want to talk, Tele-MANAS on 14416 listens, "
                "day and night.",
            ))

        if u.wants_stop(text):
            f.stop_requested = True
            self.done = True
            return self._l("ठीक है, मैं आगे से फ़ोन नहीं करूँगी। अपना ख्याल रखिए।",
                           "All right, I won't call again. Take care.")

        if u.cant_hear(text):
            louder = self._l("मैं धीरे और ज़ोर से बोलती हूँ। फ़ोन की आवाज़ थोड़ी बढ़ा लीजिए।",
                             "I'll speak slower and louder. Please turn the volume up a little.")
            again = (self._pick(REPHRASE[self.step]) if self.step in REPHRASE
                     else self._ask_current())
            return Line(f"{louder.text} {again.text}")

        if self.step.startswith("custom:"):
            self.facts.custom[self._ask_current().text] = text
            return self._advance(self._l("अच्छा, बताने के लिए धन्यवाद।",
                                         "Thank you for telling me."))

        handler = getattr(self, f"_on_{self.step}", None)
        return handler(text) if handler else self._advance()

    # ---------- steps ----------

    def _on_open(self, text: str) -> Line:
        if u.wants_later(text):
            self.facts.rescheduled = True
            self.done = True
            return self._l("बिल्कुल। मैं शाम छह बजे फिर फ़ोन करूँगी। नमस्ते।",
                    'Of course. I will call again at six this evening. Namaste.')
        if "hard_of_hearing" in self.needs and u.yes_no(text) is False:
            return self._l("मैं धीरे और ज़ोर से बोलती हूँ। फ़ोन का स्पीकर चालू कर लीजिए। अब ठीक है?",
                    "I'll speak slower and louder. Please turn on the speaker. Is that better?")
        return self._advance(self._l("बहुत अच्छा।",
                    'Very good.'))

    def _on_sleep(self, text: str) -> Line:
        hours = u.sleep_hours(text)
        if hours is None:
            return self._unclear()
        self.facts.sleep_hours = hours
        if hours < 5:
            ack = self._l("अच्छा, कम नींद सच में थका देती है।",
                    'I see, too little sleep really tires you out.')
        else:
            ack = self._l("अच्छा लगा सुनकर।",
                    'Good to hear.')
        return self._advance(ack)

    def _on_medicines(self, text: str) -> Line:
        taken = u.yes_no(text)
        if taken is None:
            return self._unclear()
        self.facts.meds_taken = taken
        if taken:
            return self._advance(self._l("बढ़िया।",
                    'Great.'))
        return self._advance(self._l("कोई बात नहीं। हो सके तो अभी ले लीजिए।",
                    "That's all right. Please take them now if you can."))

    def _on_mood(self, text: str) -> Line:
        mood = u.mood_score(text)
        if mood is None:
            return self._unclear()
        self.facts.mood = mood
        if mood <= 4:
            ack = self._l("यह सुनकर अच्छा नहीं लगा। आपने सच बताया, अच्छा किया।",
                    "I'm sorry to hear that. Thank you for being honest.")
        elif mood >= 7:
            ack = self._l("यह सुनकर बहुत अच्छा लगा।",
                    "That's lovely to hear.")
        else:
            ack = self._l("ठीक है।",
                    'All right.')
        return self._advance(ack)

    def _on_anxiety(self, text: str) -> Line:
        ans = u.yes_no(text)
        if ans is None:
            return self._unclear()
        self.facts.anxiety = ans
        ack = self._l("समझ सकती हूँ, घबराहट मुश्किल होती है।",
                    'I understand, anxiety is hard.') if ans else None
        return self._advance(ack)

    def _on_memory(self, text: str) -> Line:
        # Light check: any concrete answer counts. Never correct the member.
        self.facts.memory_ok = len(text.split()) >= 1 and not u.cant_hear(text)
        return self._advance(self._l("वाह, अच्छा है।",
                    'Oh, that sounds good.'))

    def _on_appetite(self, text: str) -> Line:
        ans = u.yes_no(text)
        if ans is None:
            return self._unclear()
        return self._advance(self._l("अच्छा।",
                    'I see.'))

    def _on_loneliness(self, text: str) -> Line:
        return self._advance(self._l("आपसे बात करके मुझे भी अच्छा लगता है।",
                    'I enjoy talking with you too.'))

    def _on_open_space(self, text: str) -> Line:
        self.facts.open_share = text
        return self._advance(self._l("मैंने सुना, धन्यवाद बताने के लिए।",
                    'I heard you. Thank you for sharing.'))
