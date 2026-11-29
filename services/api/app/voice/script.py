"""Scripted conversation engine (works with no API key).

Follows the Activity 2 call flow (docs/hackathon/round-1/activity-2-prompt.md):
opening → plan topics (sleep, medicines, mood, ...) → open space → warm close,
with the "when things go wrong" rules: later, can't hear, silence, risk, emergency.

Each line is Devanagari text: spoken by a hi-IN voice and shown as the caption.
Never romanised Hindi.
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

QUESTIONS: dict[str, Line] = {
    "sleep": Line("कल रात नींद कैसी आई? कितने घंटे सोए?"),
    "medicines": Line("आज की दवाई ली?"),
    "mood": Line("आज मन कैसा है? एक से दस में बताइए।"),
    "anxiety": Line("क्या आज घबराहट हुई?"),
    "memory": Line("आज खाने में क्या बना था?"),
    "appetite": Line("आज खाना ठीक से खाया?"),
    "loneliness": Line("आजकल किसी से बात होती है? अकेलापन तो नहीं लगता?"),
}

REPHRASE: dict[str, Line] = {
    "sleep": Line("नींद अच्छी आई या कम आई?"),
    "medicines": Line("दवाई ली, हाँ या नहीं?"),
    "mood": Line("एक से दस में, आज मन कितना अच्छा है?"),
    "anxiety": Line("घबराहट हुई, हाँ या नहीं?"),
    "memory": Line("आज कुछ खाया? क्या खाया?"),
    "appetite": Line("खाना खाया, हाँ या नहीं?"),
    "loneliness": Line("अकेलापन लगता है, हाँ या नहीं?"),
}


class ScriptedCall:
    """One check-in conversation. Call `opening()`, then `reply(text)` per member turn."""

    def __init__(self, preferred_name: str, care_lead_name: str, topics: list[str],
                 needs: list[str], circle_name: str | None = None):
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

    @property
    def step(self) -> str:
        return self.steps[self.i]

    def _ask_current(self) -> Line:
        if self.step == "open":
            return Line("क्या आप मुझे सुन पा रहे हैं? दो मिनट बात करें?")
        if self.step == "open_space":
            return Line("और कुछ है जो आप मुझसे बाँटना चाहें? मैं सुन रही हूँ।")
        if self.step == "close":
            return self._close()
        if self.step.startswith("custom:"):
            return Line(self.custom[int(self.step[7:])])
        return QUESTIONS[self.step]

    def _advance(self, prefix: Line | None = None) -> Line:
        self.i += 1
        self.tries = 0
        nxt = self._ask_current()
        if prefix is None:
            return nxt
        return Line(f"{prefix.text} {nxt.text}")

    def _recap(self) -> Line:
        bits_hi: list[str] = []
        f = self.facts
        if f.sleep_hours is not None:
            bits_hi.append(f"नींद करीब {f.sleep_hours:g} घंटे")
        if f.meds_taken is not None:
            bits_hi.append("दवाई ली" if f.meds_taken else "दवाई अभी लेनी है")
        if f.mood is not None:
            bits_hi.append(f"मूड {f.mood} पर")
        if not bits_hi:
            return Line("")
        return Line("तो आज: " + ", ".join(bits_hi) + "।")

    def _close(self) -> Line:
        self.done = True
        recap = self._recap()
        text = f"{recap.text} आपसे बात करके बहुत अच्छा लगा। अपना ख्याल रखिए। नमस्ते।".strip()
        return Line(text)

    def _unclear(self) -> Line:
        self.tries += 1
        if self.tries == 1:
            return Line("माफ़ कीजिए, मैं ठीक से समझ नहीं पाई। " + REPHRASE[self.step].text)
        self.facts.unclear.append(self.step)
        return self._advance(Line("कोई बात नहीं, आगे बढ़ते हैं।"))

    # ---------- conversation ----------

    def opening(self) -> Line:
        # Sannidhi calls as herself, to see how they are: never "on behalf of" anyone.
        hello_hi = f"नमस्ते {self.name}, मैं सन्निधि। आपका हाल-चाल पूछने के लिए फ़ोन किया।"
        if "hard_of_hearing" in self.needs:
            return Line(f"{hello_hi} मेरी आवाज़ ठीक से आ रही है?")
        return Line(f"{hello_hi} दो मिनट बात कर सकते हैं?")

    def silence(self) -> Line:
        """No speech for ~8 seconds."""
        self.facts.silent_turns += 1
        if self.facts.silent_turns == 1:
            return Line("कोई जल्दी नहीं। " + self._ask_current().text)
        if self.facts.silent_turns == 2:
            return Line("क्या आप ठीक हैं? मुझे सुन पा रहे हैं?")
        self.done = True
        return Line("लगता है अभी बात नहीं हो पा रही। मैं थोड़ी देर में फिर कोशिश करूँगी। अपना ख्याल रखिए।")

    def reply(self, text: str) -> Line:
        f = self.facts
        f.silent_turns = 0

        if u.is_emergency(text):
            f.emergency = True
            return Line("क्या आप सुरक्षित हैं? पास में कोई है? ज़रूरत हो तो अभी 112 पर फ़ोन कीजिए। "
                        "मैं आपके परिवार को अभी बता रही हूँ।")

        if u.is_risk(text):
            f.risk = True
            if not self.in_risk:
                self.in_risk = True
                return Line("यह सुनकर मुझे आपकी फ़िक्र हो रही है। आप अकेले नहीं हैं। "
                            "थोड़ा और बताएँगे, क्या चल रहा है?")

        if self.in_risk:
            # Stay with them; offer people, softly mention Tele-MANAS. Alert goes out in the
            # background after the call (consented at onboarding); never announced.
            self.in_risk = False
            who = self.circle_name or "आपके अपने"
            self.i = self.steps.index("close") - 1
            return self._advance(Line(
                f"आपने मुझे बताया, यह बहुत हिम्मत की बात है। क्या {who} आज आपसे बात करें तो "
                "अच्छा लगेगा? और कभी भी बात करनी हो, तो टेली-मानस 14416 पर दिन-रात कोई सुनता है।",
            ))

        if u.wants_stop(text):
            f.stop_requested = True
            self.done = True
            return Line("ठीक है, मैं आगे से फ़ोन नहीं करूँगी। अपना ख्याल रखिए।")

        if u.cant_hear(text):
            return Line("मैं धीरे और ज़ोर से बोलती हूँ। फ़ोन की आवाज़ थोड़ी बढ़ा लीजिए। "
                        + REPHRASE.get(self.step, self._ask_current()).text)

        if self.step.startswith("custom:"):
            self.facts.custom[self._ask_current().text] = text
            return self._advance(Line("अच्छा, बताने के लिए धन्यवाद।"))

        handler = getattr(self, f"_on_{self.step}", None)
        return handler(text) if handler else self._advance()

    # ---------- steps ----------

    def _on_open(self, text: str) -> Line:
        if u.wants_later(text):
            self.facts.rescheduled = True
            self.done = True
            return Line("बिल्कुल। मैं शाम छह बजे फिर फ़ोन करूँगी। नमस्ते।")
        if "hard_of_hearing" in self.needs and u.yes_no(text) is False:
            return Line("मैं धीरे और ज़ोर से बोलती हूँ। फ़ोन का स्पीकर चालू कर लीजिए। अब ठीक है?")
        return self._advance(Line("बहुत अच्छा।"))

    def _on_sleep(self, text: str) -> Line:
        hours = u.sleep_hours(text)
        if hours is None:
            return self._unclear()
        self.facts.sleep_hours = hours
        if hours < 5:
            ack = Line("अच्छा, कम नींद सच में थका देती है।")
        else:
            ack = Line("अच्छा लगा सुनकर।")
        return self._advance(ack)

    def _on_medicines(self, text: str) -> Line:
        taken = u.yes_no(text)
        if taken is None:
            return self._unclear()
        self.facts.meds_taken = taken
        if taken:
            return self._advance(Line("बढ़िया।"))
        return self._advance(Line("कोई बात नहीं। हो सके तो अभी ले लीजिए।"))

    def _on_mood(self, text: str) -> Line:
        mood = u.mood_score(text)
        if mood is None:
            return self._unclear()
        self.facts.mood = mood
        if mood <= 4:
            ack = Line("यह सुनकर अच्छा नहीं लगा। आपने सच बताया, अच्छा किया।")
        elif mood >= 7:
            ack = Line("यह सुनकर बहुत अच्छा लगा।")
        else:
            ack = Line("ठीक है।")
        return self._advance(ack)

    def _on_anxiety(self, text: str) -> Line:
        ans = u.yes_no(text)
        if ans is None:
            return self._unclear()
        self.facts.anxiety = ans
        ack = Line("समझ सकती हूँ, घबराहट मुश्किल होती है।") if ans else None
        return self._advance(ack)

    def _on_memory(self, text: str) -> Line:
        # Light check: any concrete answer counts. Never correct the member.
        self.facts.memory_ok = len(text.split()) >= 1 and not u.cant_hear(text)
        return self._advance(Line("वाह, अच्छा है।"))

    def _on_appetite(self, text: str) -> Line:
        ans = u.yes_no(text)
        if ans is None:
            return self._unclear()
        return self._advance(Line("अच्छा।"))

    def _on_loneliness(self, text: str) -> Line:
        return self._advance(Line("आपसे बात करके मुझे भी अच्छा लगता है।"))

    def _on_open_space(self, text: str) -> Line:
        self.facts.open_share = text
        return self._advance(Line("मैंने सुना, धन्यवाद बताने के लिए।"))
