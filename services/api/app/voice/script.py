"""Scripted conversation engine (works with no API key).

Follows the Activity 2 call flow (docs/hackathon/round-1/activity-2-prompt.md):
opening → plan topics (sleep, medicines, mood, ...) → open space → warm close,
with the "when things go wrong" rules: later, can't hear, silence, risk, emergency.

Each line has `text` (Devanagari, spoken by a hi-IN voice) and `caption`
(romanised, shown on screen).
"""

from dataclasses import dataclass, field

from app.voice import understand as u


@dataclass
class Line:
    text: str
    caption: str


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


TOPIC_ORDER = ["sleep", "medicines", "mood", "anxiety", "memory", "appetite", "loneliness"]

QUESTIONS: dict[str, Line] = {
    "sleep": Line("कल रात नींद कैसी आई? कितने घंटे सोए?",
                  "Kal raat neend kaisi aayi? Kitne ghante soye?"),
    "medicines": Line("आज की दवाई ली?", "Aaj ki dawai li?"),
    "mood": Line("आज मन कैसा है? एक से दस में बताइए।",
                 "Aaj mann kaisa hai? Ek se das mein bataiye."),
    "anxiety": Line("क्या आज घबराहट हुई?", "Kya aaj ghabrahat hui?"),
    "memory": Line("आज खाने में क्या बना था?", "Aaj khane mein kya bana tha?"),
    "appetite": Line("आज खाना ठीक से खाया?", "Aaj khana theek se khaya?"),
    "loneliness": Line("आजकल किसी से बात होती है? अकेलापन तो नहीं लगता?",
                       "Aajkal kisi se baat hoti hai? Akelapan to nahi lagta?"),
}

REPHRASE: dict[str, Line] = {
    "sleep": Line("नींद अच्छी आई या कम आई?", "Neend achhi aayi ya kam aayi?"),
    "medicines": Line("दवाई ली, हाँ या नहीं?", "Dawai li, haan ya nahi?"),
    "mood": Line("एक से दस में, आज मन कितना अच्छा है?", "Ek se das mein, aaj mann kitna achha hai?"),
    "anxiety": Line("घबराहट हुई, हाँ या नहीं?", "Ghabrahat hui, haan ya nahi?"),
    "memory": Line("आज कुछ खाया? क्या खाया?", "Aaj kuch khaya? Kya khaya?"),
    "appetite": Line("खाना खाया, हाँ या नहीं?", "Khana khaya, haan ya nahi?"),
    "loneliness": Line("अकेलापन लगता है, हाँ या नहीं?", "Akelapan lagta hai, haan ya nahi?"),
}


class ScriptedCall:
    """One check-in conversation. Call `opening()`, then `reply(text)` per member turn."""

    def __init__(self, preferred_name: str, care_lead_name: str, topics: list[str],
                 needs: list[str], circle_name: str | None = None):
        self.name = preferred_name
        self.lead = care_lead_name
        self.circle_name = circle_name
        self.needs = needs
        self.steps = ["open"] + [t for t in TOPIC_ORDER if t in topics] + ["open_space", "close"]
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
            return Line("क्या आप मुझे सुन पा रहे हैं? दो मिनट बात करें?",
                        "Kya aap mujhe sun pa rahe hain? Do minute baat karein?")
        if self.step == "open_space":
            return Line("और कुछ बताना चाहेंगे? मैं सुन रही हूँ।",
                        "Aur kuch batana chahenge? Main sun rahi hoon.")
        if self.step == "close":
            return self._close()
        return QUESTIONS[self.step]

    def _advance(self, prefix: Line | None = None) -> Line:
        self.i += 1
        self.tries = 0
        nxt = self._ask_current()
        if prefix is None:
            return nxt
        return Line(f"{prefix.text} {nxt.text}", f"{prefix.caption} {nxt.caption}")

    def _recap(self) -> Line:
        bits_hi, bits_en = [], []
        f = self.facts
        if f.sleep_hours is not None:
            bits_hi.append(f"नींद करीब {f.sleep_hours:g} घंटे")
            bits_en.append(f"neend kareeb {f.sleep_hours:g} ghante")
        if f.meds_taken is not None:
            bits_hi.append("दवाई ली" if f.meds_taken else "दवाई अभी लेनी है")
            bits_en.append("dawai li" if f.meds_taken else "dawai abhi leni hai")
        if f.mood is not None:
            bits_hi.append(f"मन {f.mood} पर")
            bits_en.append(f"mann {f.mood} par")
        if not bits_hi:
            return Line("", "")
        return Line("तो आज: " + ", ".join(bits_hi) + "।", "To aaj: " + ", ".join(bits_en) + ".")

    def _close(self) -> Line:
        self.done = True
        recap = self._recap()
        text = f"{recap.text} आपसे बात करके बहुत अच्छा लगा। अपना ख्याल रखिए। नमस्ते।".strip()
        caption = (f"{recap.caption} Aapse baat karke bahut achha laga. Apna khayal rakhiye. "
                   "Namaste.").strip()
        return Line(text, caption)

    def _unclear(self) -> Line:
        self.tries += 1
        if self.tries == 1:
            return Line("माफ़ कीजिए, मैं ठीक से समझ नहीं पाई। " + REPHRASE[self.step].text,
                        "Maaf kijiye, main theek se samajh nahi paayi. "
                        + REPHRASE[self.step].caption)
        self.facts.unclear.append(self.step)
        return self._advance(Line("कोई बात नहीं, आगे बढ़ते हैं।", "Koi baat nahi, aage badhte hain."))

    # ---------- conversation ----------

    def opening(self) -> Line:
        hello_hi = f"नमस्ते {self.name}, मैं सन्निधि, {self.lead} की तरफ़ से।"
        hello_en = f"Namaste {self.name}, main Sannidhi, {self.lead} ki taraf se."
        if "hard_of_hearing" in self.needs:
            return Line(f"{hello_hi} मेरी आवाज़ ठीक से आ रही है?",
                        f"{hello_en} Meri awaaz theek se aa rahi hai?")
        return Line(f"{hello_hi} क्या दो मिनट बात कर सकते हैं?",
                    f"{hello_en} Kya do minute baat kar sakte hain?")

    def silence(self) -> Line:
        """No speech for ~8 seconds."""
        self.facts.silent_turns += 1
        if self.facts.silent_turns == 1:
            return Line("कोई जल्दी नहीं। " + self._ask_current().text,
                        "Koi jaldi nahi. " + self._ask_current().caption)
        if self.facts.silent_turns == 2:
            return Line("क्या आप ठीक हैं? मुझे सुन पा रहे हैं?",
                        "Kya aap theek hain? Mujhe sun pa rahe hain?")
        self.done = True
        return Line("लगता है अभी बात नहीं हो पा रही। मैं थोड़ी देर में फिर कोशिश करूँगी। अपना ख्याल रखिए।",
                    "Lagta hai abhi baat nahi ho pa rahi. Main thodi der mein phir koshish "
                    "karungi. Apna khayal rakhiye.")

    def reply(self, text: str) -> Line:
        f = self.facts
        f.silent_turns = 0

        if u.is_emergency(text):
            f.emergency = True
            return Line("क्या आप सुरक्षित हैं? पास में कोई है? ज़रूरत हो तो अभी 112 पर फ़ोन कीजिए। "
                        "मैं आपके परिवार को अभी बता रही हूँ।",
                        "Kya aap surakshit hain? Paas mein koi hai? Zaroorat ho to abhi 112 par "
                        "phone kijiye. Main aapke parivaar ko abhi bata rahi hoon.")

        if u.is_risk(text):
            f.risk = True
            if not self.in_risk:
                self.in_risk = True
                return Line("यह सुनकर मुझे आपकी फ़िक्र हो रही है। आप अकेले नहीं हैं। "
                            "थोड़ा और बताएँगे, क्या चल रहा है?",
                            "Yeh sunkar mujhe aapki fikr ho rahi hai. Aap akele nahi hain. "
                            "Thoda aur batayenge, kya chal raha hai?")

        if self.in_risk:
            # Stay with them; offer people, softly mention Tele-MANAS. Alert goes out in the
            # background after the call (consented at onboarding); never announced.
            self.in_risk = False
            who = self.circle_name or "आपके अपने"
            who_en = self.circle_name or "aapke apne"
            self.i = self.steps.index("close") - 1
            return self._advance(Line(
                f"आपने मुझे बताया, यह बहुत हिम्मत की बात है। क्या {who} आज आपसे बात करें तो "
                "अच्छा लगेगा? और कभी भी बात करनी हो, तो टेली-मानस 14416 पर दिन-रात कोई सुनता है।",
                f"Aapne mujhe bataya, yeh bahut himmat ki baat hai. Kya {who_en} aaj aapse baat "
                "karein to achha lagega? Aur kabhi bhi baat karni ho, to Tele-MANAS 14416 par "
                "din-raat koi sunta hai.",
            ))

        if u.wants_stop(text):
            f.stop_requested = True
            self.done = True
            return Line("ठीक है, मैं आगे से फ़ोन नहीं करूँगी। डॉक्टर को बता दूँगी। अपना ख्याल रखिए।",
                        "Theek hai, main aage se phone nahi karungi. Doctor ko bata dungi. "
                        "Apna khayal rakhiye.")

        if u.cant_hear(text):
            return Line("मैं धीरे और ज़ोर से बोलती हूँ। फ़ोन की आवाज़ थोड़ी बढ़ा लीजिए। "
                        + REPHRASE.get(self.step, self._ask_current()).text,
                        "Main dheere aur zor se bolti hoon. Phone ki awaaz thodi badha lijiye. "
                        + REPHRASE.get(self.step, self._ask_current()).caption)

        handler = getattr(self, f"_on_{self.step}", None)
        return handler(text) if handler else self._advance()

    # ---------- steps ----------

    def _on_open(self, text: str) -> Line:
        if u.wants_later(text):
            self.facts.rescheduled = True
            self.done = True
            return Line("बिल्कुल। मैं शाम छह बजे फिर फ़ोन करूँगी। नमस्ते।",
                        "Bilkul. Main shaam chhe baje phir phone karungi. Namaste.")
        if "hard_of_hearing" in self.needs and u.yes_no(text) is False:
            return Line("मैं धीरे और ज़ोर से बोलती हूँ। फ़ोन का स्पीकर चालू कर लीजिए। अब ठीक है?",
                        "Main dheere aur zor se bolti hoon. Phone ka speaker chaalu kar lijiye. "
                        "Ab theek hai?")
        return self._advance(Line("बहुत अच्छा।", "Bahut achha."))

    def _on_sleep(self, text: str) -> Line:
        hours = u.sleep_hours(text)
        if hours is None:
            return self._unclear()
        self.facts.sleep_hours = hours
        if hours < 5:
            ack = Line("अच्छा, कम नींद सच में थका देती है।", "Achha, kam neend sach mein thaka deti hai.")
        else:
            ack = Line("अच्छा लगा सुनकर।", "Achha laga sunkar.")
        return self._advance(ack)

    def _on_medicines(self, text: str) -> Line:
        taken = u.yes_no(text)
        if taken is None:
            return self._unclear()
        self.facts.meds_taken = taken
        if taken:
            return self._advance(Line("बढ़िया।", "Badhiya."))
        return self._advance(Line("कोई बात नहीं। हो सके तो अभी ले लीजिए।",
                                  "Koi baat nahi. Ho sake to abhi le lijiye."))

    def _on_mood(self, text: str) -> Line:
        mood = u.mood_score(text)
        if mood is None:
            return self._unclear()
        self.facts.mood = mood
        if mood <= 4:
            ack = Line("यह सुनकर अच्छा नहीं लगा। आपने सच बताया, अच्छा किया।",
                       "Yeh sunkar achha nahi laga. Aapne sach bataya, achha kiya.")
        elif mood >= 7:
            ack = Line("यह सुनकर बहुत अच्छा लगा।", "Yeh sunkar bahut achha laga.")
        else:
            ack = Line("ठीक है।", "Theek hai.")
        return self._advance(ack)

    def _on_anxiety(self, text: str) -> Line:
        ans = u.yes_no(text)
        if ans is None:
            return self._unclear()
        self.facts.anxiety = ans
        ack = Line("समझ सकती हूँ, घबराहट मुश्किल होती है।",
                   "Samajh sakti hoon, ghabrahat mushkil hoti hai.") if ans else None
        return self._advance(ack)

    def _on_memory(self, text: str) -> Line:
        # Light check: any concrete answer counts. Never correct the member.
        self.facts.memory_ok = len(text.split()) >= 1 and not u.cant_hear(text)
        return self._advance(Line("वाह, अच्छा है।", "Waah, achha hai."))

    def _on_appetite(self, text: str) -> Line:
        ans = u.yes_no(text)
        if ans is None:
            return self._unclear()
        return self._advance(Line("अच्छा।", "Achha."))

    def _on_loneliness(self, text: str) -> Line:
        return self._advance(Line("आपसे बात करके मुझे भी अच्छा लगता है।",
                                  "Aapse baat karke mujhe bhi achha lagta hai."))

    def _on_open_space(self, text: str) -> Line:
        self.facts.open_share = text
        return self._advance(Line("मैंने सुना, धन्यवाद बताने के लिए।",
                                  "Maine suna, dhanyavaad batane ke liye."))
