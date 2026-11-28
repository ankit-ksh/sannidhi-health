from app.alerts import CallFacts, evaluate, family_message


def calm(**kw) -> CallFacts:
    return CallFacts(**{"mood": 7, "meds_taken": True, "risk": False, "speech_rate": 4.0,
                        **kw})


def test_no_calls_is_green():
    assert evaluate([]).status == "green"


def test_stable_history_is_green():
    assert evaluate([calm() for _ in range(6)]).status == "green"


def test_risk_in_latest_call_is_red_regardless_of_history():
    assert evaluate([calm(risk=True)] + [calm()] * 5).status == "red"


def test_one_low_call_is_not_enough():
    assert evaluate([calm(mood=3)] + [calm()] * 5).status == "green"


def test_two_low_mood_calls_below_own_baseline_is_amber():
    verdict = evaluate([calm(mood=3), calm(mood=4)] + [calm()] * 5)
    assert verdict.status == "amber"
    assert any(r.code == "mood_low" for r in verdict.reasons)


def test_low_mood_is_relative_to_the_members_own_normal():
    # Someone whose usual mood is 4 is not flagged for a 4.
    assert evaluate([calm(mood=4)] * 7).status == "green"


def test_missed_medicines_twice_in_three_calls_is_amber():
    verdict = evaluate([calm(meds_taken=False), calm(), calm(meds_taken=False), calm()])
    assert verdict.status == "amber"


def test_slower_speech_than_baseline_is_amber():
    verdict = evaluate([calm(speech_rate=3.2), calm(speech_rate=3.3)] + [calm()] * 4)
    assert any(r.code == "speech_slower" for r in verdict.reasons)


def test_unanswered_calls_are_amber():
    assert evaluate([calm(answered=False), calm(answered=False), calm()]).status == "amber"


def test_family_message_never_contains_clinical_detail():
    msg = family_message("Ravi", "red")
    assert "Ravi" in msg and "risk" not in msg.lower()
