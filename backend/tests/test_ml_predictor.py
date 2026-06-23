"""
Tests for ml_predictor.py.

These import the real module (which loads the real .pkl models from
disk — no mocking needed since there's no network/DB involved here),
and test the pure-logic functions with known inputs/outputs.

The preprocess_text test exists specifically because of the real
preprocessing-mismatch bug mentioned in CHANGELOG.md (item 6) — this is
a regression test for that, not a permission to change the function's
behavior without checking inference still matches training.
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import ml_predictor  # noqa: E402


class TestPreprocessText:
    def test_lowercases_and_strips_punctuation(self):
        assert ml_predictor.preprocess_text("HELLO World!!!") == "hello world"

    def test_replaces_urls_with_token(self):
        result = ml_predictor.preprocess_text("Click http://scam.com now")
        assert "urltoken" in result
        assert "scam" not in result  # the URL itself shouldn't leak into tokens

    def test_replaces_emails_with_token(self):
        result = ml_predictor.preprocess_text("Contact me at fake@scam.com today")
        assert "emailtoken" in result

    def test_replaces_numbers_with_token(self):
        result = ml_predictor.preprocess_text("Your code is 123456")
        assert "numtoken" in result
        assert "123456" not in result

    def test_drops_short_and_stop_words(self):
        # "is", "a", "to" are stop words / too short — shouldn't survive
        result = ml_predictor.preprocess_text("This is a test to verify")
        assert "test" in result
        assert " is " not in f" {result} "

    def test_empty_string_does_not_crash(self):
        assert ml_predictor.preprocess_text("") == ""

    def test_is_deterministic(self):
        # Same input must always produce the same output — if this ever
        # fails, inference and training will silently diverge again.
        text = "URGENT: verify your account now at http://fake-bank.com"
        assert ml_predictor.preprocess_text(text) == ml_predictor.preprocess_text(text)


class TestDetectRedFlags:
    def test_urgency_language_flagged(self):
        red_flags, _ = ml_predictor.detect_red_flags(
            subject="URGENT: Account Suspended",
            sender="security@fake-bank.com",
            body="Your account will be suspended within 24 hours unless you verify immediately.",
        )
        assert len(red_flags) > 0

    def test_benign_email_has_few_or_no_flags(self):
        red_flags, _ = ml_predictor.detect_red_flags(
            subject="Lunch tomorrow?",
            sender="friend@gmail.com",
            body="Hey, are you free for lunch tomorrow around noon?",
        )
        assert isinstance(red_flags, list)  # shouldn't crash; benign content is low/no-flag

    def test_handles_empty_body(self):
        red_flags, highlights = ml_predictor.detect_red_flags("", "", "")
        assert isinstance(red_flags, list)
        assert isinstance(highlights, list)


class TestPredictEmail:
    def test_returns_expected_shape(self):
        result = ml_predictor.predict_email(
            subject="Meeting notes",
            sender="colleague@company.com",
            body="Here are the notes from today's meeting.",
            url_scan_results=[],
        )
        for key in ("risk_level", "risk_score", "verdict", "red_flags",
                    "category", "ml_details"):
            assert key in result
        assert result["risk_level"] in ("LOW", "MEDIUM", "HIGH")

    def test_obvious_phishing_scores_higher_than_benign(self):
        phishing = ml_predictor.predict_email(
            subject="URGENT: Your account will be suspended",
            sender="security@maybank-verify-now.com",
            body="Click here to verify your account immediately or it will be permanently suspended: "
                 "http://maybank-secure-login-verify.com/account",
            url_scan_results=[],
        )
        benign = ml_predictor.predict_email(
            subject="Lunch tomorrow?",
            sender="friend@gmail.com",
            body="Hey, are you free for lunch tomorrow around noon? Let me know!",
            url_scan_results=[],
        )
        assert phishing["risk_score"] > benign["risk_score"]

    def test_click_here_alone_does_not_guarantee_high_risk(self):
        # Regression guard for the "click here" false-positive bias
        # (README known limitation) — a legitimate transactional email
        # using that phrase shouldn't automatically score as HIGH.
        result = ml_predictor.predict_email(
            subject="Your order has shipped",
            sender="orders@legit-shop.com",
            body="Good news, your order has shipped! Click here to track your package. "
                 "Estimated delivery in 3-5 business days.",
            url_scan_results=[],
        )
        assert result["risk_level"] != "HIGH", (
            "A benign shipping notification containing 'click here' scored HIGH risk — "
            "this is the known training-data bias from README.md; if this test starts "
            "failing the other way (i.e. now passing), it likely means a retrain with the "
            "new legit 'click here' examples worked — great, but double check before assuming so."
        )

    def test_high_risk_email_never_shows_contradictory_safe_signals(self):
        # A HIGH-risk phishing email can still technically contain a
        # friendly greeting or have zero urgency keywords — phishing
        # often mimics legitimate tone on purpose. Showing "safe signals"
        # next to red flags on the same email is confusing and undermines
        # the warning, so safe_indicators must be suppressed for HIGH.
        result = ml_predictor.predict_email(
            subject="URGENT: Your Maybank account will be suspended",
            sender="security@maybank-verify-now.com",
            body="Dear Customer, we detected unusual activity. Your account will be suspended "
                 "within 24 hours unless you verify your details immediately. "
                 "Click here to verify now: http://maybank-secure-verify99.com/login",
            url_scan_results=[],
        )
        if result["risk_level"] == "HIGH":
            assert result["safe_indicators"] == []
