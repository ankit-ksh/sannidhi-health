"""Voice markers from the member's own speech, measured on raw audio with Parselmouth (Praat).

- articulation rate: syllables per second of actual speaking (pauses excluded)
- pause ratio: share of time inside answers spent in pauses of 250 ms or more

Syllables are counted as intensity peaks with pitch, in the spirit of de Jong & Wempe (2009).
We compare each member only with their own baseline, so the absolute values matter less
than their consistency.
"""

import io
import wave
from dataclasses import dataclass

import numpy as np

MIN_PAUSE_S = 0.25
SILENCE_DB_BELOW_PEAK = 25.0
MIN_DIP_DB = 2.0
MIN_SPEECH_S = 2.0


@dataclass(frozen=True)
class SpeechMarkers:
    speech_rate: float  # syllables per second of speaking
    pause_ratio: float  # 0..1
    speaking_s: float


@dataclass
class _Segment:
    syllables: int
    phonation_s: float
    pause_s: float


def read_wav(data: bytes) -> tuple[np.ndarray, int]:
    with wave.open(io.BytesIO(data)) as w:
        if w.getsampwidth() != 2:
            raise ValueError("Expected 16-bit PCM WAV")
        frames = w.readframes(w.getnframes())
        samples = np.frombuffer(frames, dtype="<i2").astype(np.float64) / 32768.0
        if w.getnchannels() > 1:
            samples = samples.reshape(-1, w.getnchannels()).mean(axis=1)
        return samples, w.getframerate()


def _analyse(samples: np.ndarray, rate: int) -> _Segment | None:
    import parselmouth  # imported lazily: heavy native module

    if len(samples) < rate * 0.5:
        return None
    sound = parselmouth.Sound(samples, sampling_frequency=rate)
    intensity = sound.to_intensity(minimum_pitch=75, time_step=0.01)
    db = intensity.values[0]
    times = intensity.xs()
    if not len(db) or np.max(db) <= 0:
        return None
    threshold = np.max(db) - SILENCE_DB_BELOW_PEAK
    voiced = db > threshold
    idx = np.flatnonzero(voiced)
    if len(idx) == 0:
        return None
    first, last = idx[0], idx[-1]
    step = times[1] - times[0] if len(times) > 1 else 0.01

    # Internal pauses: silent runs of at least MIN_PAUSE_S between first and last voiced frame.
    pause_s, run = 0.0, 0
    for v in voiced[first:last + 1]:
        if not v:
            run += 1
        else:
            if run * step >= MIN_PAUSE_S:
                pause_s += run * step
            run = 0
    span_s = (last - first + 1) * step
    phonation_s = max(span_s - pause_s, 0.0)

    # Syllable nuclei: local intensity peaks above threshold, separated by a dip, with pitch.
    pitch = sound.to_pitch(time_step=0.01, pitch_floor=75, pitch_ceiling=500)
    syllables, last_peak_db, valley = 0, None, np.inf
    for k in range(max(first, 1), min(last, len(db) - 2) + 1):
        valley = min(valley, db[k])
        if db[k] > threshold and db[k] >= db[k - 1] and db[k] > db[k + 1]:
            if last_peak_db is None or (min(last_peak_db, db[k]) - valley) >= MIN_DIP_DB:
                f0 = pitch.get_value_at_time(times[k])
                if f0 == f0 and f0 > 0:  # not NaN
                    syllables += 1
                    last_peak_db, valley = db[k], np.inf
    return _Segment(syllables, phonation_s, pause_s)


def speech_markers(wav_segments: list[bytes]) -> SpeechMarkers | None:
    """Combine the member's answer segments into one set of markers (None if too little speech)."""
    total_syll, total_phon, total_pause = 0, 0.0, 0.0
    for data in wav_segments:
        try:
            samples, rate = read_wav(data)
        except (wave.Error, ValueError, EOFError):
            continue
        seg = _analyse(samples, rate)
        if seg:
            total_syll += seg.syllables
            total_phon += seg.phonation_s
            total_pause += seg.pause_s
    if total_phon < MIN_SPEECH_S:
        return None
    return SpeechMarkers(
        speech_rate=round(total_syll / total_phon, 2),
        pause_ratio=round(total_pause / (total_phon + total_pause), 2),
        speaking_s=round(total_phon, 1),
    )
