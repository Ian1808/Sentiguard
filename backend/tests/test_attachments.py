"""
Tests for app.py's attachment-scanning heuristics. Pure logic, no
network/DB — analyze_attachment() just inspects a filename/mime/size.
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app as flask_app_module  # noqa: E402

analyze_attachment = flask_app_module.analyze_attachment
apply_attachment_findings = flask_app_module.apply_attachment_findings


class TestAnalyzeAttachment:
    def test_benign_pdf_has_no_flags(self):
        flags, boost = analyze_attachment("invoice.pdf")
        assert flags == []
        assert boost == 0

    def test_executable_is_flagged_high(self):
        flags, boost = analyze_attachment("setup.exe")
        assert len(flags) >= 1
        assert boost >= 40

    def test_script_extensions_flagged(self):
        for ext in [".js", ".vbs", ".bat", ".ps1", ".jar"]:
            flags, boost = analyze_attachment(f"file{ext}")
            assert boost >= 40, f"{ext} should be flagged as dangerous"

    def test_double_extension_trick_flagged_higher_than_plain_exe(self):
        plain_flags, plain_boost = analyze_attachment("setup.exe")
        disguised_flags, disguised_boost = analyze_attachment("invoice.pdf.exe")
        assert disguised_boost > plain_boost
        assert any("double" in f.lower() for f in disguised_flags)

    def test_macro_enabled_office_flagged_moderately(self):
        flags, boost = analyze_attachment("budget.xlsm")
        assert len(flags) == 1
        assert 0 < boost < 40  # real risk, but not executable-level

    def test_archive_flagged_lightly(self):
        flags, boost = analyze_attachment("photos.zip")
        assert len(flags) == 1
        assert 0 < boost < 20

    def test_empty_filename_does_not_crash(self):
        flags, boost = analyze_attachment("")
        assert flags == []
        assert boost == 0

    def test_no_extension_does_not_crash(self):
        flags, boost = analyze_attachment("README")
        assert flags == []
        assert boost == 0


class TestApplyAttachmentFindings:
    def test_no_attachments_leaves_analysis_unchanged_except_empty_list(self):
        analysis = {"risk_score": 10, "risk_level": "LOW", "red_flags": [], "safe_indicators": ["x"]}
        apply_attachment_findings(analysis, [])
        assert analysis["attachments"] == []
        assert analysis["risk_score"] == 10
        assert analysis["safe_indicators"] == ["x"]

    def test_dangerous_attachment_escalates_to_high_and_clears_safe_indicators(self):
        analysis = {"risk_score": 20, "risk_level": "LOW", "red_flags": [],
                    "safe_indicators": ["Contains personalised greeting"], "explanation": "Looks fine."}
        apply_attachment_findings(analysis, [{"filename": "invoice.pdf.exe", "mimeType": "application/x-msdownload", "size": 1000}])
        assert analysis["risk_level"] == "HIGH"
        assert analysis["safe_indicators"] == []
        assert len(analysis["red_flags"]) >= 1

    def test_benign_attachment_does_not_escalate(self):
        analysis = {"risk_score": 15, "risk_level": "LOW", "red_flags": [], "safe_indicators": ["x"]}
        apply_attachment_findings(analysis, [{"filename": "photo.jpg", "mimeType": "image/jpeg", "size": 50000}])
        assert analysis["risk_level"] == "LOW"
        assert analysis["safe_indicators"] == ["x"]
