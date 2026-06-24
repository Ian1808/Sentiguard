#!/usr/bin/env python3
"""
validate_model.py — CI safety gate for automated retraining.
─────────────────────────────────────────────────────────────
Run after train_email_model.py, before committing new .pkl files.
Exits non-zero (failing the CI job, blocking deploy) if the freshly
trained model doesn't meet minimum bars on:
  1. Sanity check pass rate (the same bias smoke test from training)
  2. Held-out cross-validation accuracy
  3. A regression check against the PREVIOUS model currently in production
     — a retrain that scores noticeably worse than what's already live
     should never auto-replace it, even if it clears the absolute bars.

This is the guardrail that prevents an automated pipeline from quietly
re-introducing the kind of bias this project already hit once (the
Enron-vs-generic-spam problem) without a human noticing.
"""
import os, sys, re, pickle, json
import pandas as pd
from sanity_checks import SANITY_CHECKS

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.join(SCRIPT_DIR, "..", "models")

MIN_SANITY_PASS_RATE = 0.85   # at least 85% of smoke-test cases must pass
MIN_ENSEMBLE_ACC     = 0.95   # held-out accuracy floor
MAX_ACC_REGRESSION   = 0.02   # new model can't score >2pp worse than the live one

STOP = {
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
    'shall','may','must','yang','dan','di','ke','dari','untuk','pada','dengan','ini',
    'itu','adalah','akan','atau','juga','telah','tidak','kami','anda','saya','kita',
    'mereka','dia','sila','boleh','ialah','bagi','oleh','dalam','sebagai','seperti',
    'jika','kepada','tetapi','kerana','supaya','hanya','masih','lagi','sudah','belum',
}

def preprocess(text):
    text = str(text).lower()
    text = re.sub(r'http\S+|www\S+', ' urltoken ', text)
    text = re.sub(r'[\w.+-]+@[\w-]+\.[\w.]+', ' emailtoken ', text)
    text = re.sub(r'\d+', ' numtoken ', text)
    text = re.sub(r'[^a-z\s]', ' ', text)
    return ' '.join(w for w in text.split() if w not in STOP and len(w) > 2)


def run_sanity_check(ensemble_path):
    with open(ensemble_path, "rb") as f:
        d = pickle.load(f)
    tfidf, lr, cnb, svc, weights = d['tfidf'], d['lr'], d['cnb'], d['svc'], d['weights']

    clean = [preprocess(t) for t, _ in SANITY_CHECKS]
    vec = tfidf.transform(clean)
    prob = weights[0]*lr.predict_proba(vec) + weights[1]*cnb.predict_proba(vec) + weights[2]*svc.predict_proba(vec)

    correct = 0
    for (text, expected), p in zip(SANITY_CHECKS, prob[:, 1]):
        pred = 1 if p >= 0.5 else 0
        if pred == expected:
            correct += 1
    pass_rate = correct / len(SANITY_CHECKS)
    ensemble_acc = d.get('ensemble_acc', None)
    return pass_rate, ensemble_acc


def main():
    new_path = os.path.join(MODELS_DIR, "email_ensemble.pkl")
    prev_path = os.path.join(MODELS_DIR, "email_ensemble.pkl.previous")

    if not os.path.exists(new_path):
        print("FAIL: no email_ensemble.pkl found — training must have failed silently.")
        sys.exit(1)

    print("Validating freshly trained model...")
    pass_rate, ensemble_acc = run_sanity_check(new_path)
    print(f"  Sanity check pass rate: {pass_rate*100:.1f}% (minimum required: {MIN_SANITY_PASS_RATE*100:.0f}%)")
    print(f"  Held-out ensemble accuracy: {ensemble_acc*100:.2f}% (minimum required: {MIN_ENSEMBLE_ACC*100:.0f}%)")

    # Per-language breakdown (informational only, not a hard gate yet) —
    # an aggregate accuracy number can hide one language performing much
    # worse than the other, exactly the kind of hidden bias this project
    # has hit before (see module docstring re: Enron-vs-spam).
    report_path = os.path.join(MODELS_DIR, "eval_report.json")
    if os.path.exists(report_path):
        try:
            with open(report_path) as f:
                report = json.load(f)
            by_lang = report.get("by_language", {})
            if by_lang:
                print("  Per-language breakdown (informational, not a hard gate yet):")
                for lang_code, m in by_lang.items():
                    print(f"    {lang_code.upper()}: n={m['count']:,}  acc={m['accuracy']*100:.2f}%  "
                          f"precision={m['precision']:.3f}  recall={m['recall']:.3f}  f1={m['f1']:.3f}")
        except Exception as e:
            print(f"  (Could not read eval_report.json for per-language breakdown: {e})")
    else:
        print("  No eval_report.json found — per-language breakdown unavailable (older training run?).")

    failures = []
    if pass_rate < MIN_SANITY_PASS_RATE:
        failures.append(f"Sanity pass rate {pass_rate*100:.1f}% below minimum {MIN_SANITY_PASS_RATE*100:.0f}%")
    if ensemble_acc is None or ensemble_acc < MIN_ENSEMBLE_ACC:
        failures.append(f"Held-out accuracy below minimum {MIN_ENSEMBLE_ACC*100:.0f}%")

    # Regression check against whatever was live before this retrain
    if os.path.exists(prev_path):
        prev_pass_rate, prev_acc = run_sanity_check(prev_path)
        print(f"  Previous (live) model: pass rate {prev_pass_rate*100:.1f}%, accuracy {prev_acc*100:.2f}%")
        if prev_acc and ensemble_acc < (prev_acc - MAX_ACC_REGRESSION):
            failures.append(
                f"New model accuracy ({ensemble_acc*100:.2f}%) regressed more than "
                f"{MAX_ACC_REGRESSION*100:.0f}pp vs live model ({prev_acc*100:.2f}%)"
            )
        if prev_pass_rate and pass_rate < prev_pass_rate:
            print(f"  NOTE: sanity pass rate dropped vs live model ({prev_pass_rate*100:.1f}% -> {pass_rate*100:.1f}%) "
                  f"— not a hard failure on its own, but worth a manual look.")
    else:
        print("  No previous model found to compare against (first run) — skipping regression check.")

    if failures:
        print("\nFAIL — new model will NOT be deployed:")
        for f in failures:
            print(f"  - {f}")
        sys.exit(1)

    print("\nPASS — new model cleared all checks, safe to deploy.")
    sys.exit(0)


if __name__ == "__main__":
    main()
