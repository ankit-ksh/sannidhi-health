from app.plan_parser import parse_plan


def test_parses_the_demo_dictation():
    plan = parse_plan("Call Monday and Thursday 8 pm in Hindi, ask sleep, medicines, mood; "
                      "alert his mother if mood stays low across two calls.")
    assert plan.days == ["mon", "thu"]
    assert plan.time == "20:00"
    assert plan.language == "hi-IN"
    assert plan.topics == ["sleep", "medicines", "mood"]
    assert plan.alert_rule == "alert his mother if mood stays low across two calls"


def test_parses_minutes_and_morning():
    assert parse_plan("Tuesday 10:30 am").time == "10:30"


def test_daily_means_every_day():
    assert len(parse_plan("call daily at 9 am").days) == 7


def test_hinglish_words():
    plan = parse_plan("Somvar aur guruvar, neend aur dawai poochna")
    assert plan.days == ["mon", "thu"]
    assert plan.topics == ["sleep", "medicines"]


def test_missing_fields_stay_empty():
    plan = parse_plan("please check on her")
    assert plan.days == [] and plan.time is None and plan.language is None
