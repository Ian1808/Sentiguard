# SentiGuard Email Model — v2 (bias fix)

## TL;DR
The original model wasn't biased because of bad architecture — it was biased because of bad data. The "legitimate" class was trained almost entirely on 2001 Enron corporate email, and the "phishing" class was mostly generic commercial spam (pharmacy ads, SEO spam) rather than actual credential-theft attempts. Same model architecture, properly sourced data → measurably better results (see test below).

## What was wrong (diagnosis)

1. **"Legit" = Enron jargon, not modern email.** Both major Kaggle sources (six-corpus combined, subhajournal) draw their "safe" class overwhelmingly from 2001 Enron corporate correspondence. Real modern legitimate email — marketing newsletters, shipping notices, app notifications — looks nothing like that, so it statistically resembled the "phishing" class more than the "safe" class.
2. **"Phishing" = mostly generic spam.** Sampling showed label=1 rows were dominated by pharmacy ads, "increase your size" spam, and SEO link-building spam — real, but not phishing specifically (no credential harvesting, no impersonation).
3. **Your Malaysian custom data was 55 short template fragments** (5-10 words, no email structure), repeated 5× = memorization of fixed phrases, not real generalization, at ~1% of total training volume.

## What changed

| | v1 (old) | v2 (this folder) |
|---|---|---|
| Primary "scam/phishing" source | Mixed six-corpus + subhajournal (mostly generic spam) | **Nazario.csv + Nigerian_Fraud.csv** — genuine, unmixed phishing/419-fraud corpora |
| "Legit" source | Almost entirely Enron | Enron + CEAS_08 **capped at 3,000 rows each**, clearly labeled supplementary, plus much larger synthetic modern-email set |
| Local/Malaysian context | 55 fragments × 5 reps | **475 full synthetic emails**, slot-filled for genuine variety (shipping, banking, LHDN, EPF, scams) — see `training/generate_synthetic_emails.py` |
| Architecture | TF-IDF + LR/CNB/SVC ensemble | **Same** — this was a data problem, not an architecture problem |

## Results

Same held-out test methodology, same model type. On a hard test set designed to expose the Enron bias (marketing-flavored legit email, politely-worded phishing without obvious "URGENT" trigger words):

| Test case | v1 | v2 |
|---|---|---|
| "20% off, limited time, shop now" (legit marketing) | ❌ flagged SCAM (0.84) | ✅ LEGIT (0.37) |
| "free trial ends in 3 days, upgrade now" (legit) | ❌ flagged SCAM (0.56) | ✅ LEGIT (0.33) |
| "subscription renews soon, manage billing" (legit) | ❌ flagged SCAM (0.63) | ✅ LEGIT (0.32) |
| Politely-worded "security review" phishing | ⚠️ barely caught (0.57) | ✅ confidently caught (0.82) |

Standard held-out test split: **98.5% accuracy**, balanced precision/recall (0.98/0.99 legit, 0.99/0.98 scam) — see full training output when you run the script.

**Known remaining limitation:** emails containing "click here" still skew toward SCAM regardless of context, because that phrase is heavily scam-coded across every source dataset. Worth knowing about, not hidden.

## Automated weekly retraining (CI pipeline)

`.github/workflows/retrain-model.yml` runs every Monday (and on-demand via the Actions tab):

1. Downloads the source datasets fresh from Kaggle
2. Regenerates the synthetic English + Malay data
3. Retrains the model
4. **Runs `validate_model.py` as a hard safety gate** before anything gets deployed:
   - Sanity check pass rate must be ≥85%
   - Held-out accuracy must be ≥95%
   - New model can't score more than 2 percentage points worse than the model currently live (regression check against a backup of the previous model)
5. Only if all checks pass: commits the new `.pkl` files and pushes to `main` — Render then auto-redeploys exactly like a normal manual push
6. If any check fails: the job fails, nothing gets committed, the live model keeps running untouched, and GitHub automatically emails you a workflow-failure notification

**This is the guardrail that stops the pipeline from silently reintroducing bias** — a retrain that quietly drifts back toward something like the original Enron-skewed model would fail the gate and never reach production.

### One-time setup required

To let the workflow download Kaggle datasets, add two repo secrets (GitHub repo → Settings → Secrets and variables → Actions → New repository secret):
- `KAGGLE_USERNAME` — your Kaggle username
- `KAGGLE_KEY` — your Kaggle API key (Kaggle → Account → Create New API Token, downloads a `kaggle.json` containing both values)

No other setup needed — `permissions: contents: write` in the workflow file already grants it push access using GitHub's built-in token.

### Honest limitation

The Kaggle source datasets (Nazario, Nigerian Fraud, etc.) are static historical corpora — they don't grow new rows weekly. So this pipeline mainly protects against **configuration drift and gives you a safe place to drop in new real-world samples over time** (e.g. if you start collecting actual reported scam emails), rather than magically discovering brand-new threats every week on its own. If you want genuinely fresh threat data, consider wiring in a feed that actually updates frequently — e.g. for the URL classifier specifically, services like OpenPhish or PhishTank publish continuously updated phishing URL lists, which would be a more honest fit for "automated updates" than the static email corpora used here.

## How to retrain yourself

1. Download these into `ml/data/` (not included here — too large to ship in this package):
   - `Nazario.csv` and `Nigerian_Fraud.csv` — extract from Kaggle: naserabdullahalam/phishing-email-dataset (download as zip, you'll get the individual corpus files, not just the combined one)
   - `CEAS_08.csv` and `Enron.csv` — same zip, also individual files
2. `synthetic_legit.csv` / `synthetic_scam.csv` are already included, or regenerate with:
   ```bash
   cd ml/training
   python3 generate_synthetic_emails.py
   ```
3. Run training:
   ```bash
   python3 train_email_model.py
   ```
   This overwrites `ml/models/email_classifier.pkl` and `email_ensemble.pkl` — your backend will use the new models on next restart, no code change needed in `app.py` or `ml_predictor.py`.

## Extending the synthetic data further

`generate_synthetic_emails.py` is just a list of template lambdas with random slot-fills. To add more coverage:
- Add new lambda entries to `LEGIT_TEMPLATES` or `SCAM_TEMPLATES`
- Increase `SYNTH_REPEAT` in `train_email_model.py` if you want synthetic data to carry more weight relative to the real corpora
- Consider adding more "click here" legit examples specifically (newsletters, password resets, dashboard links) to address the known remaining limitation above

## On "is NLP better for this?"

TF-IDF + classical ML *is* NLP — just bag-of-words rather than semantic embeddings. A transformer-based model (e.g. DistilBERT, sentence-transformers) would likely generalize better to paraphrased/novel scam wording, since it understands meaning rather than just word overlap. But it comes with real costs for this deployment: ~250MB+ model size vs. ~5MB here, and noticeably slower inference — risky on a free-tier Render instance that already cold-starts after inactivity. Worth revisiting once the product has traction and can justify a paid tier with more RAM/CPU headroom; not the highest-value next step right now given the data fix already closed most of the gap.

## Critical bug fix: training/inference preprocessing mismatch

While building dynamic "What To Do" advice, testing surfaced a serious pre-existing bug: **`backend/ml_predictor.py`'s `preprocess_text()` (used at inference time, in the live app) did not match `ml/training/train_email_model.py`'s `preprocess()` (used to build the TF-IDF vectorizer's vocabulary)**:

- Training used placeholder tokens `urltoken`/`emailtoken`/`numtoken`; inference used `url`/`num` and never replaced emails at all
- Training stripped both English AND Malay stopwords; inference only stripped a small English-only list

Net effect: every analysis the deployed app ran was silently losing signal — URLs and numbers contributed nothing (since the vectorizer's vocabulary has no entry for the literal tokens inference was producing), and Malay filler words diluted the real content words' weight. This explains scores that looked validated during training but came out noticeably weaker in production (e.g. a Malay lottery scam scoring LOW/55 instead of the MEDIUM/68+ it should score).

**Fixed** by making `ml_predictor.py`'s preprocessing byte-for-byte identical to the training script. If you ever touch either file again, keep them in sync — there's a comment in both files pointing at this requirement now.

## Malay-language support (added)

The model previously had **zero** Bahasa Malaysia training data — its TF-IDF vocabulary didn't recognize Malay words at all, so a scam written in Malay only got flagged if it happened to share English words, digits, or URL patterns with the English training data.

Added `generate_synthetic_malay_emails.py` — same template+slot-filling approach as the English generator, covering common Malaysian legit (Shopee, Grab, Maybank, CIMB, Unifi, LHDN, KWSP, AirAsia) and scam patterns (account suspension, lottery wins, customs fees, fake loans, job scams, OTP scams), including both full formal-letter style and shorter SMS-style scam phrasing.

Also added a Bahasa Malaysia stopword list to `train_email_model.py`'s preprocessing step, kept separate from the English stopword list since both languages now coexist in training data.

**Result on Malay-language sanity checks:** 10/10 correct (previously, with zero Malay data, the model got correct answers somewhat by coincidence — matching on shared digits/URL patterns rather than real Malay understanding — and missed a legitimate Unifi bill notification as a false positive). One iteration was needed: an initial pass under-covered short-form, greeting-less scam phrasing (closer to how real scam texts read), which was fixed by adding more of that style to the templates.

**Known limitation:** still synthetic data, not real-world Malay scam samples. If you can get access to actual reported Malay-language scam emails (e.g. via a Cybersecurity Malaysia collaboration, as in your roadmap), replacing/supplementing the synthetic set with real examples would likely improve generalization further — synthetic templates, however varied, still have a "shape" the model could in theory learn to recognize as synthetic rather than the underlying scam pattern itself.
