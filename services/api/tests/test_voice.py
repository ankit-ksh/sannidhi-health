import io
import wave

import numpy as np

from app.voice import understand as u
from app.voice.analysis import speech_markers
from app.voice.script import ScriptedCall


def test_understands_hindi_romanised_and_english():
    assert u.sleep_hours("करीब छह घंटे") == 6
    assert u.sleep_hours("neend nahi aayi") == 2.0
    assert u.sleep_hours("7 hours") == 7
    assert u.yes_no("हाँ, ले ली") is True
    assert u.yes_no("nahi, bhool gaya") is False
    assert u.yes_no("sunna") is None  # "na" inside a word is not a no
    assert u.yes_no("dal chawal khaya") is True
    assert u.yes_no("nahi khaya") is None
    assert u.mood_score("aaj mann udaas hai") == 3
    assert u.mood_score("आठ") == 8
    assert u.is_risk("ab jeene ka mann nahi karta")
    assert not u.is_risk("aaj thaka hua hoon")


def _call(topics=("sleep", "medicines", "mood")) -> ScriptedCall:
    return ScriptedCall("Ravi", "Dr. Meera", list(topics), [], "Sunita")


def test_happy_path_collects_facts_and_closes():
    c = _call()
    assert "Ravi" in c.opening().text
    c.reply("haan boliye")
    assert c.step == "sleep"
    c.reply("chhe ghante")
    c.reply("haan le li")
    c.reply("saat")
    assert c.step == "open_space"
    end = c.reply("bas sab theek hai")
    assert c.done and "नमस्ते" in end.text
    assert (c.facts.sleep_hours, c.facts.meds_taken, c.facts.mood) == (6, True, 7)


def test_unclear_answer_is_rephrased_once_then_skipped():
    c = _call()
    c.reply("haan")
    assert c.step == "sleep"
    c.reply("pata nahi kya")
    assert c.step == "sleep"
    c.reply("hmm")
    assert c.step == "medicines" and c.facts.unclear == ["sleep"]


def test_risk_statement_is_flagged_and_offers_people():
    c = _call()
    c.reply("haan")
    first = c.reply("jeene ka mann nahi karta")
    assert c.facts.risk and not c.done and "फ़िक्र" in first.text
    second = c.reply("bas aise hi")
    assert "Sunita" in second.text and "14416" in second.text and c.done


def test_three_silences_end_the_call():
    c = _call()
    c.silence()
    c.silence()
    c.silence()
    assert c.done


def _speechlike_wav(seconds: float, syllables_per_s: float, rate: int = 16000) -> bytes:
    t = np.arange(int(seconds * rate)) / rate
    envelope = (np.sin(np.pi * syllables_per_s * t) ** 2)
    voice = sum(np.sin(2 * np.pi * f * t) / k for k, f in enumerate((140, 280, 420), 1))
    pcm = (0.3 * envelope * voice / 2 * 32767).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


def test_speech_markers_track_rate():
    fast = speech_markers([_speechlike_wav(4, 5)])
    slow = speech_markers([_speechlike_wav(4, 3)])
    assert fast and slow and fast.speech_rate > slow.speech_rate
    assert speech_markers([_speechlike_wav(0.4, 4)]) is None


def test_plans_own_question_is_asked_as_written_and_kept():
    c = ScriptedCall("Ravi", "Dr. Meera", ["sleep", "क्या आपको चीज़ें याद रहती हैं?"], [], None)
    c.opening()
    c.reply("हाँ")
    assert "याद रहती" in c.reply("सात घंटे सोया").text
    assert c.step.startswith("custom:")
    c.reply("कभी कभी भूल जाता हूँ")
    assert c.facts.custom == {"क्या आपको चीज़ें याद रहती हैं?": "कभी कभी भूल जाता हूँ"}
    assert c.step == "open_space"
