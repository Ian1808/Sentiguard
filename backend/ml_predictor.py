"""
SentiGuard ML Predictor v2
Loads trained models and provides prediction + retraining functions.
"""

import os, re, json, pickle
from datetime import datetime
import numpy as np
import pandas as pd

BASE_DIR     = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR   = os.path.join(BASE_DIR, "..", "ml", "models")
KEYWORDS_DIR = os.path.join(BASE_DIR, "..", "ml", "data")

# ── Load models ───────────────────────────────────────────────
print("[ML] Loading models...")

with open(os.path.join(MODELS_DIR, "email_classifier.pkl"), "rb") as f:
    email_pipeline = pickle.load(f)

# Load ensemble if available (LR + CNB + LinearSVC)
_ensemble = None
_ensemble_tfidf = None
_ensemble_lr    = None
_ensemble_cnb   = None
_ensemble_svc   = None
_ensemble_w     = [0.50, 0.25, 0.25]
MODEL_INFO = {"ensemble_acc": None, "trained_at": None}

try:
    _ensemble_path = os.path.join(MODELS_DIR, "email_ensemble.pkl")
    with open(_ensemble_path, "rb") as f:
        _ens = pickle.load(f)
        _ensemble_tfidf = _ens["tfidf"]
        _ensemble_lr    = _ens["lr"]
        _ensemble_cnb   = _ens["cnb"]
        _ensemble_svc   = _ens["svc"]
        _ensemble_w     = _ens.get("weights", [0.50, 0.25, 0.25])
        _ensemble       = True
        MODEL_INFO["ensemble_acc"] = _ens.get("ensemble_acc")
        MODEL_INFO["trained_at"] = datetime.fromtimestamp(os.path.getmtime(_ensemble_path)).isoformat()

        # Full evaluation report (precision/recall/F1, per-language and
        # per-source breakdown, cross-validation, sanity check) — written
        # by train_email_model.py. Optional: older models trained before
        # this existed simply won't have one, which is fine, the admin
        # status page falls back to just the accuracy float in that case.
        try:
            with open(os.path.join(MODELS_DIR, "eval_report.json")) as _ef:
                MODEL_INFO["eval_report"] = json.load(_ef)
        except FileNotFoundError:
            MODEL_INFO["eval_report"] = None

        print("[ML] Ensemble model loaded (LR + CNB + SVC)")
except Exception as e:
    print(f"[ML] Ensemble not found, using single model: {e}")

with open(os.path.join(MODELS_DIR, "url_classifier.pkl"), "rb") as f:
    url_data      = pickle.load(f)
    url_model     = url_data["model"]
    feature_names = url_data["feature_names"]

with open(os.path.join(MODELS_DIR, "utils.json")) as f:
    utils = json.load(f)

SUSPICIOUS_WORDS = utils["suspicious_words"]
SUSPICIOUS_TLDS  = utils["suspicious_tlds"]
TRUSTED_DOMAINS  = utils.get("trusted_domains", [
    "google.com","facebook.com","microsoft.com","apple.com","amazon.com",
    "github.com","youtube.com","linkedin.com","twitter.com","instagram.com",
    "shopee.com","lazada.com","grab.com","maybank.com","cimb.com",
    "gov.my","edu.my","org.my","com.my","net.my",
    "spotify.com","netflix.com","dropbox.com","zoom.us","slack.com",
])

# ── Load keywords.json (replaces all hard-coded lists) ──────────
_kw_path = os.path.join(KEYWORDS_DIR, "keywords.json")
try:
    with open(_kw_path) as _f:
        _kw = json.load(_f)
    print(f"[ML] keywords.json loaded from {_kw_path}")
except FileNotFoundError:
    print(f"[ML] WARNING: keywords.json not found at {_kw_path} — using fallback defaults")
    _kw = {}

BRAND_WORDS_URL      = _kw.get("brand_words", [
    "paypal","bank","secure","verify","login","amazon","apple","google","microsoft"
])
FREE_EMAIL_DOMAINS   = _kw.get("free_email_domains", ["gmail.com","yahoo.com","hotmail.com","outlook.com"])
IMPERSONATED_BRANDS  = _kw.get("impersonated_brands", ["bank","paypal","amazon","apple","microsoft"])
SENSITIVE_PHRASES    = _kw.get("sensitive_phrases", ["password","credit card","bank account"])
THREAT_PHRASES       = _kw.get("threat_phrases", ["arrest","lawsuit","legal action","penalty"])
TRUSTED_SENDER_DOMS  = _kw.get("trusted_sender_domains", ["google.com","microsoft.com","apple.com"])
MITIGATION_ADVICE    = _kw.get("mitigation", {
    "HIGH":   ["Do not click any links.", "Report this email as phishing.", "Delete the email."],
    "MEDIUM": ["Verify the sender carefully.", "Do not click links directly."],
    "LOW":    ["This email appears safe.", "Always verify unexpected requests."],
})

print("[ML] Models loaded successfully.")


# ── Stopwords ─────────────────────────────────────────────────
STOP_WORDS = {
    'i','me','my','myself','we','our','ours','ourselves','you','your','yours',
    'yourself','he','him','his','himself','she','her','hers','herself','it','its',
    'itself','they','them','their','theirs','themselves','what','which','who','whom',
    'this','that','these','those','am','is','are','was','were','be','been','being',
    'have','has','had','having','do','does','did','doing','a','an','the','and','but',
    'if','or','because','as','until','while','of','at','by','for','with','about',
    'against','between','into','through','during','before','after','above','below',
    'to','from','up','down','in','out','on','off','over','under','again','further',
    'then','once','here','there','when','where','why','how','all','both','each',
    'few','more','most','other','some','such','no','nor','not','only','own','same',
    'so','than','too','very','s','t','can','will','just','don','should','now','d',
    'll','m','o','re','ve','y','ain','also','however','would','could','might',
    'shall','may','must',
    # Bahasa Malaysia stopwords — the model now has Malay training data, so
    # this list MUST match train_email_model.py's preprocessing exactly, or
    # the TF-IDF vectorizer's vocabulary won't line up with what's actually
    # fed in at inference time (this was a real bug: Malay scam emails were
    # scoring far lower in production than during training validation).
    'yang','dan','di','ke','dari','untuk','pada','dengan','ini','itu','adalah',
    'akan','atau','juga','telah','tidak','kami','anda','saya','kita','mereka',
    'dia','sila','boleh','ialah','bagi','oleh','dalam','sebagai','seperti','jika',
    'kepada','tetapi','kerana','supaya','hanya','masih','lagi','sudah','belum',
    'satu','dua','tiga','semua','setiap','suatu','para','antara','tanpa','melalui',
    'serta','sama','lebih','sangat','amat','mana','bila','sini','sana','itulah',
    'inilah','adakah','apakah','ada','bukan','tak','pun','lah','kah','nya','mu','ku',
}


# ── Text preprocessing ────────────────────────────────────────
# CRITICAL: this must stay byte-for-byte consistent with the preprocess()
# function in ml/training/train_email_model.py. The TF-IDF vectorizer's
# vocabulary was built from that function's output — if this drifts from
# it (different placeholder tokens, different stopword list), the model
# silently loses signal on every prediction without throwing any error.
def preprocess_text(text: str) -> str:
    text = str(text).lower()
    text = re.sub(r"http\S+|www\S+", " urltoken ", text)
    text = re.sub(r"[\w.+-]+@[\w-]+\.[\w.]+", " emailtoken ", text)
    text = re.sub(r"\d+", " numtoken ", text)
    text = re.sub(r"[^a-z\s]", " ", text)
    tokens = [w for w in text.split() if w not in STOP_WORDS and len(w) > 2]
    return " ".join(tokens)


# ── URL feature extraction (24 features) ─────────────────────
def extract_url_features(url: str) -> list:
    url         = str(url).lower().strip()
    if not url.startswith("http"): url = "http://" + url
    domain_part = re.sub(r"https?://", "", url)
    domain      = domain_part.split("/")[0].split("?")[0]
    path        = "/".join(domain_part.split("/")[1:]) if "/" in domain_part else ""
    bare        = domain.lstrip("www.") if domain.startswith("www.") else domain
    tld         = "." + bare.split(".")[-1] if "." in bare else ""
    is_trusted  = any(domain.endswith(td) or td in domain for td in TRUSTED_DOMAINS)

    BRAND_WORDS = BRAND_WORDS_URL  # loaded from ml/data/keywords.json

    has_sus_tld = 1 if tld in SUSPICIOUS_TLDS else 0
    path_login  = 1 if any(w in path for w in ["login","signin","verify","secure","account","password","update","confirm"]) else 0
    brand_combo = 1 if bool(re.search(r"(secure|verify|account|login|bank|paypal|amazon|apple)[-_.]"
                                      r"(secure|verify|login|account)", domain)) else 0

    features = [
        len(url),                                                                      # url_length
        len(domain),                                                                   # domain_length
        len(path),                                                                     # path_length
        url.count("."),                                                                # num_dots
        url.count("-"),                                                                # num_hyphens
        url.count("_"),                                                                # num_underscores
        url.count("/"),                                                                # num_slashes
        sum(c.isdigit() for c in url),                                               # num_digits
        sum(c in "@?=&%#~+" for c in url),                                           # num_special
        1 if re.search(r"\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}", domain) else 0,  # has_ip
        1 if "@" in url else 0,                                                       # has_at_symbol
        1 if "//" in path else 0,                                                     # has_double_slash
        1 if url.startswith("https") else 0,                                          # has_https
        max(0, len(domain.split(".")) - 2),                                           # num_subdomains
        sum(w in url for w in SUSPICIOUS_WORDS),                                      # suspicious_words
        has_sus_tld,                                                                   # suspicious_tld
        sum(c.isdigit() for c in domain) / (len(domain) + 1),                        # domain_digit_ratio
        1 if re.search(r":\d+", domain) else 0,                                      # has_port
        path.count("/"),                                                               # path_depth
        1 if any(w in url for w in ["redirect","url=","goto=","redir="]) else 0,     # has_redirect
        1 if is_trusted else 0,                                                        # is_trusted_domain
        len(domain.split(".")[0]) if domain else 0,                                   # subdomain_length
        1 if re.search(r"[a-z]{20,}", domain.split(".")[0] if domain else "") else 0, # very_long_subdomain
        sum(1 for p in domain.split(".") if len(p) > 15),                             # long_domain_parts
        1 if any(b in domain for b in BRAND_WORDS) else 0,                           # brand_in_domain
        domain.count("-"),                                                             # hyphen_count_domain
        len(re.split(r"[-.]", domain)),                                               # domain_token_count
        path_login,                                                                    # path_has_login
        int(bool(re.search(r"\d{3,}", bare.split(".")[0] if "." in bare else bare))), # suspicious_numbers
        min(len(path.split("/")) - 1, 10) if path else 0,                             # path_segments
        min(len(domain_part.split("?")[1]) if "?" in domain_part else 0, 200),       # query_length
        1 if "%" in url else 0,                                                        # has_hex
        brand_combo,                                                                   # brand_brand_combo
    ]
    return features


# ── Scam trigger words — loaded from utils.json (dataset-derived) ────────
# These are loaded at startup so they reflect what the training data captured.
# Categories: urgency, prize_lottery, financial_fraud, credential_phishing,
#             impersonation, sensitive_info_request, malaysian_scams
_trigger_categories = utils.get("scam_trigger_words", {})

# Flatten all categories into a single list for backward-compatible checks
URGENCY_WORDS = []
for _words in _trigger_categories.values():
    URGENCY_WORDS.extend(_words)
URGENCY_WORDS = list(set(URGENCY_WORDS))  # deduplicate

def detect_red_flags(subject: str, sender: str, body: str):
    """
    Detect red flags using dataset-derived trigger word categories loaded
    from utils.json. Each category produces a specific, labelled flag.

    Returns (flags, highlight_terms) — flags is the existing human-readable
    list; highlight_terms is a flat, deduped list of the exact matched words
    so the frontend can highlight them directly inside the displayed email
    body, instead of just listing them disconnected from the actual text.
    """
    flags = []
    highlight_terms = []
    text  = (subject + " " + body).lower()

    # ── Check each trigger category from the dataset ─────────────
    category_labels = {
        "urgency":               "Urgency/pressure language detected",
        "prize_lottery":         "Prize or lottery language detected",
        "financial_fraud":       "Financial fraud indicators detected",
        "credential_phishing":   "Credential phishing language detected",
        "impersonation":         "Impersonation or authority claim detected",
        "sensitive_info_request":"Requests for sensitive personal information",
        "malaysian_scams":       "Malaysian-specific scam pattern detected",
    }
    for cat, label in category_labels.items():
        words_in_cat = _trigger_categories.get(cat, [])
        found = [w for w in words_in_cat if w in text]
        if found:
            examples = ", ".join(found[:3])
            flags.append(f"{label}: \"{examples}\"")
            highlight_terms.extend(found)

    # ── Sender domain spoofing check (FREE_EMAIL_DOMAINS + IMPERSONATED_BRANDS from keywords.json) ──
    sender_lower = sender.lower()
    if any(d in sender_lower for d in FREE_EMAIL_DOMAINS) and \
       any(b in sender_lower for b in IMPERSONATED_BRANDS):
        flags.append("Sender uses a free email domain to impersonate a trusted organisation")

    # ── Suspicious URL TLD check ──────────────────────────────────
    urls = re.findall(r"https?://[^\s\"'<>]+", body)
    for url in urls[:3]:
        domain = re.sub(r"https?://", "", url).split("/")[0]
        sus_tlds = utils.get("suspicious_tlds", [".xyz",".top",".click",".online",".tk",".ml",".ga",".cf"])
        if any(domain.endswith(t) for t in sus_tlds):
            flags.append(f"Suspicious URL domain detected: {domain}")
            highlight_terms.append(url)
            break

    # Dedupe while preserving order, drop anything trivially short (avoids
    # highlighting noise like single short words that match too broadly)
    seen = set()
    deduped_terms = []
    for t in highlight_terms:
        tl = t.lower()
        if tl not in seen and len(t) > 2:
            seen.add(tl)
            deduped_terms.append(t)

    return flags, deduped_terms


def detect_safe_indicators(subject: str, sender: str, body: str, url_scan_results: list = None) -> list:
    safe = []
    sender_lower = sender.lower()
    # TRUSTED_SENDER_DOMS loaded from ml/data/keywords.json
    if any(d in sender_lower for d in TRUSTED_SENDER_DOMS):
        safe.append("Email from verified trusted domain")

    text = (subject + " " + body).lower()
    urgency_count = sum(1 for w in URGENCY_WORDS if w in text)
    if urgency_count == 0:
        safe.append("No urgency or pressure tactics detected")

    if re.search(r"dear \w+|hi \w+|hello \w+", body.lower()):
        safe.append("Contains personalised greeting")

    # SENSITIVE_PHRASES loaded from ml/data/keywords.json
    if not any(s in text for s in SENSITIVE_PHRASES):
        safe.append("Does not request sensitive personal information")

    # VirusTotal-confirmed clean links — only claim this if links were
    # actually checked; an email with zero links shouldn't get credit
    # for "clean" links it never had.
    checked = [r for r in (url_scan_results or []) if r.get("status") == "checked"]
    if checked and all(r.get("malicious", 0) == 0 and r.get("suspicious", 0) == 0 for r in checked):
        safe.append(f"All {len(checked)} link(s) checked clean by VirusTotal")

    return safe


def generate_mitigation(risk_level, category, red_flags, safe_indicators,
                         sender, vt_malicious, vt_suspicious, url_probs) -> list:
    """
    Build "What To Do" advice tailored to what was ACTUALLY detected in this
    specific email — not just a fixed 2-3 line list per risk tier. Pulls from
    red_flags (which already encode WHY something looked risky), VirusTotal
    results, and category, so a lottery scam gets different advice than a
    credential-phishing attempt, even though both might score HIGH.
    """
    steps = []
    flags_text = " ".join(red_flags).lower()

    # ── VirusTotal-confirmed link risk — most concrete, most actionable ──
    if vt_malicious > 0:
        steps.append(
            f"{vt_malicious} security vendor(s) on VirusTotal flagged a link in this email as "
            f"malicious — do not click it, even if it looks like it goes somewhere familiar."
        )
    elif vt_suspicious > 0:
        steps.append(
            f"{vt_suspicious} security vendor(s) flagged a link in this email as suspicious — "
            f"avoid clicking until you can verify it directly with the organisation."
        )

    # ── Red-flag-specific advice (only added if that flag actually fired) ──
    if "credential phishing" in flags_text:
        steps.append("Never enter your password, OTP, or login details through a link in an email — "
                      "go to the service directly by typing its address yourself or using your saved bookmark.")
    if "prize or lottery" in flags_text:
        steps.append("Legitimate prizes or lucky draws never ask you to pay a fee or share bank details "
                      "to \"release\" winnings — that request alone confirms this is a scam.")
    if "financial fraud" in flags_text:
        steps.append("Do not transfer money, share your bank account number, or share an OTP based on this email.")
    if "impersonation or authority" in flags_text:
        steps.append("Contact the organisation this email claims to be from using a phone number or website "
                      "you already know — not any contact info given in this email itself.")
    if "sensitive personal information" in flags_text:
        steps.append("Do not reply with your IC number, card details, or passwords — no legitimate "
                      "organisation asks for these over email.")
    if "malaysian-specific scam pattern" in flags_text:
        steps.append("This matches a known Malaysian scam pattern — you can report it to the National Scam "
                      "Response Centre (call 997) or via the Semak Mule app to check the bank account involved.")
    if "free email domain to impersonate" in flags_text:
        steps.append(f"The sender address ({sender}) uses a free/public email domain while claiming to "
                      f"represent an organisation — real companies send from their own domain, not gmail.com/yahoo.com etc.")
    if "suspicious url domain" in flags_text:
        steps.append("The link domain in this email uses a pattern commonly seen in phishing sites — "
                      "avoid visiting it directly.")

    # ── Category-specific closing action ──────────────────────────
    if risk_level == "HIGH":
        steps.append("Report this email as phishing through your email provider, then delete it.")
    elif risk_level == "MEDIUM":
        if category == "Spam":
            steps.append("This looks like unsolicited marketing/spam rather than a targeted scam — "
                         "safe to ignore or mark as spam, but avoid clicking promotional links from unknown senders.")
        else:
            steps.append("Treat this with caution — verify the sender through a separate, trusted channel "
                         "before acting on anything it asks you to do.")
    else:  # LOW / Legitimate
        if safe_indicators:
            steps.append("This email shows the patterns of a normal, legitimate message: "
                         + "; ".join(s[0].lower() + s[1:] for s in safe_indicators) + ".")
        else:
            steps.append("No major threat patterns were detected in this email.")
        steps.append("As a general habit, still avoid entering passwords or payment details through email links — "
                     "go to the service directly when in doubt.")

    # Always cap to a reasonable, readable length
    return steps[:6] if steps else ["No specific concerns detected — standard email caution still applies."]


# ── Main prediction function ──────────────────────────────────
def predict_email(subject: str, sender: str, body: str, url_scan_results: list) -> dict:
    full_text  = f"{subject} {sender} {body}"
    clean_text = preprocess_text(full_text)

    # Email scam probability — use ensemble if available
    if _ensemble:
        try:
            X_vec = _ensemble_tfidf.transform([clean_text])
            p_lr  = float(_ensemble_lr.predict_proba(X_vec)[0][1])
            p_cnb = float(_ensemble_cnb.predict_proba(X_vec)[0][1])
            p_svc = float(_ensemble_svc.predict_proba(X_vec)[0][1])
            scam_prob = (_ensemble_w[0]*p_lr + _ensemble_w[1]*p_cnb + _ensemble_w[2]*p_svc)
        except Exception:
            email_proba = email_pipeline.predict_proba([clean_text])[0]
            scam_prob   = float(email_proba[1])
    else:
        email_proba = email_pipeline.predict_proba([clean_text])[0]
        scam_prob   = float(email_proba[1])

    # URL phishing probability
    # NOTE: The URL ML model is used only as a weak signal.
    # VirusTotal (90+ scanners) is the authoritative URL checker.
    # URL ML score is capped at 0.5 contribution to avoid false positives
    # on legitimate complex URLs (google.com, maybank2u.com.my etc.)
    url_probs    = []
    url_ml_probs = []
    urls_in_body = re.findall(r"https?://[^\s\"'<>]+", body)
    for url in urls_in_body[:5]:
        feats = extract_url_features(url)
        prob  = url_model.predict_proba(
            pd.DataFrame([feats], columns=feature_names)
        )[0][1]
        url_ml_probs.append(prob)
        # Only use ML score if highly confident (>0.85) AND no HTTPS
        # This avoids penalising complex legit URLs
        adjusted = prob if (prob > 0.85 and not url.startswith("https")) else prob * 0.4
        url_probs.append(adjusted)

    # Factor in VirusTotal results — this is the AUTHORITATIVE signal
    vt_malicious = sum(r.get("malicious", 0) for r in url_scan_results if r.get("status") == "checked")
    vt_suspicious = sum(r.get("suspicious", 0) for r in url_scan_results if r.get("status") == "checked")
    if vt_malicious > 0:
        url_probs.append(0.95)   # VT confirmed malicious — strong signal
    elif vt_suspicious > 0:
        url_probs.append(0.70)   # VT suspicious — moderate signal

    max_url_prob    = max(url_probs) if url_probs else 0.0
    max_url_ml_prob = max(url_ml_probs) if url_ml_probs else 0.0

    # Combined risk score — email content is primary signal (70%)
    # URL is secondary (30%) to avoid false positives from ML URL model
    if url_probs:
        combined = (scam_prob * 0.70) + (max_url_prob * 0.30)
    else:
        combined = scam_prob

    risk_score = int(combined * 100)

    # Risk level thresholds
    if risk_score >= 70:
        risk_level = "HIGH"
    elif risk_score >= 60:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    # Category — risk level is checked FIRST: if the model says LOW risk,
    # the email is "Legitimate" no matter what words it happens to contain.
    # (Previously, keyword matches like "verify"/"account" force-labelled
    # an email "Phishing" even when the model itself said it was low-risk —
    # a real legit "verify your email to activate your account" signup
    # confirmation would get mislabelled regardless of actual risk score.)
    text_lower = full_text.lower()
    if risk_level == "LOW":
        category = "Legitimate"
    elif any(w in text_lower for w in ["prize","winner","lottery","congratulations","lucky draw"]):
        category = "Scam"
    elif any(w in text_lower for w in ["verify","login","account","suspended","password","banking"]):
        category = "Phishing"
    elif any(w in text_lower for w in ["buy now","discount","offer","limited time","click here","free"]):
        category = "Spam"
    elif max_url_prob > 0.7:
        category = "Phishing"
    else:
        category = "Suspicious"

    red_flags, highlight_terms = detect_red_flags(subject, sender, body)
    safe_indicators = detect_safe_indicators(subject, sender, body, url_scan_results)

    # If the model's overall verdict is "Legitimate", don't show keyword-based
    # red flags like "credential phishing language detected" — that directly
    # contradicts the verdict and is confusing (e.g. a real account-signup
    # "verify your email" message containing the word "verify" shouldn't show
    # a phishing-style red flag once we've already decided it's legitimate).
    if category == "Legitimate":
        red_flags = []
        highlight_terms = []

    # Same logic in reverse: a HIGH-risk email showing "safe signals" like
    # "contains personalised greeting" right next to its red flags is
    # confusing and undermines the warning — phishing emails routinely use
    # a friendly greeting and clean-looking links specifically to seem
    # legitimate, so those signals carry no weight once the model has
    # already concluded this is dangerous.
    if risk_level == "HIGH":
        safe_indicators = []

    if risk_level == "HIGH":
        verdict = f"This email shows strong indicators of {category.lower()} with a risk score of {risk_score}/100."
    elif risk_level == "MEDIUM":
        verdict = "This email contains some suspicious patterns and should be treated with caution."
    else:
        verdict = "This email appears legitimate with no major threat indicators detected."

    explanation_parts = []
    if scam_prob > 0.6:
        explanation_parts.append(
            f"The email content classifier assigned a {scam_prob*100:.0f}% probability of this being a scam or phishing email."
        )
    if max_url_prob > 0.5:
        explanation_parts.append(
            f"One or more URLs in this email have a {max_url_prob*100:.0f}% probability of being phishing links."
        )
    if vt_malicious > 0:
        explanation_parts.append(
            f"VirusTotal flagged {vt_malicious} URL(s) in this email as malicious across multiple security scanners."
        )
    if not explanation_parts:
        explanation_parts.append(
            "The email content and links appear safe based on our ML analysis. No major threat patterns were detected."
        )
    explanation = " ".join(explanation_parts)

    # Dynamic, context-aware "What To Do" advice — built from what was
    # actually detected in THIS email (red flags, VirusTotal results,
    # category), not just a fixed list per risk tier.
    mitigation = generate_mitigation(
        risk_level, category, red_flags, safe_indicators,
        sender, vt_malicious, vt_suspicious, url_probs,
    )

    # ── Score breakdown for transparency ──────────────────────────
    email_contribution = round(scam_prob * 0.70 * 100, 1) if url_probs else round(scam_prob * 100, 1)
    url_contribution   = round(max_url_prob * 0.30 * 100, 1) if url_probs else 0.0

    # Ensemble weights detail
    if _ensemble:
        p_lr_pct  = round(_ensemble_w[0] * 100)
        p_cnb_pct = round(_ensemble_w[1] * 100)
        p_svc_pct = round(_ensemble_w[2] * 100)
        ensemble_detail = f"LR {p_lr_pct}% + CNB {p_cnb_pct}% + LinearSVC {p_svc_pct}%"
    else:
        ensemble_detail = "Logistic Regression (single model)"

    score_breakdown = {
        "email_score":        round(scam_prob * 100, 1),
        "email_weight":       70 if url_probs else 100,
        "email_contribution": email_contribution,
        "url_score":          round(max_url_prob * 100, 1),
        "url_weight":         30 if url_probs else 0,
        "url_contribution":   url_contribution,
        "has_urls":           bool(url_probs),
        "vt_malicious":       vt_malicious,
        "vt_suspicious":      vt_suspicious,
        "final_score":        risk_score,
        "threshold_high":     70,
        "threshold_medium":   60,
        "ensemble":           ensemble_detail,
        "formula":            "(Email Score × 70%) + (URL Score × 30%)" if url_probs else "Email Score only (no URLs detected)",
    }

    return {
        "risk_level":      risk_level,
        "risk_score":      risk_score,
        "verdict":         verdict,
        "red_flags":       red_flags,
        "highlight_terms": highlight_terms,
        "safe_indicators": safe_indicators,
        "explanation":     explanation,
        "mitigation":      mitigation,
        "category":        category,
        "ml_details": {
            "email_scam_probability":   round(scam_prob * 100, 1),
            "url_phishing_probability": round(max_url_prob * 100, 1),
            "model":                    f"Ensemble ({ensemble_detail}) + Random Forest (URL)",
            "score_breakdown":          score_breakdown,
        }
    }


# ── Online retraining ─────────────────────────────────────────
_retrain_buffer = []
RETRAIN_EVERY   = 10   # increased to avoid single-class errors

def retrain_with_sample(text: str, label: int):
    """
    Incrementally retrain the email classifier with corrected labels.
    Only retrains when buffer contains BOTH classes to avoid single-class error.
    """
    global email_pipeline, _retrain_buffer

    clean = preprocess_text(text)
    _retrain_buffer.append((clean, label))

    # Keep buffer at most 50 samples
    if len(_retrain_buffer) > 50:
        _retrain_buffer = _retrain_buffer[-50:]

    if len(_retrain_buffer) >= RETRAIN_EVERY:
        labels_in_buffer = set(s[1] for s in _retrain_buffer)

        # Only retrain if we have BOTH classes (0 and 1)
        if len(labels_in_buffer) < 2:
            print(f"[ML] Skipping retrain — buffer has only one class: {labels_in_buffer}")
            return

        try:
            texts  = [s[0] for s in _retrain_buffer]
            labels = [s[1] for s in _retrain_buffer]

            vectorizer = email_pipeline.named_steps["tfidf"]
            clf        = email_pipeline.named_steps["clf"]

            X_new      = vectorizer.transform(texts)
            clf.max_iter = 500
            clf.fit(X_new, labels)

            model_path = os.path.join(MODELS_DIR, "email_classifier.pkl")
            with open(model_path, "wb") as f:
                pickle.dump(email_pipeline, f)

            print(f"[ML] Retrained with {len(_retrain_buffer)} samples ({labels.count(0)} legit, {labels.count(1)} scam). Model updated.")
            _retrain_buffer = []

        except Exception as e:
            print(f"[ML] Retraining error: {e}")
