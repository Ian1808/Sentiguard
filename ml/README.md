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

## Malay-language support (added)

The model previously had **zero** Bahasa Malaysia training data — its TF-IDF vocabulary didn't recognize Malay words at all, so a scam written in Malay only got flagged if it happened to share English words, digits, or URL patterns with the English training data.

Added `generate_synthetic_malay_emails.py` — same template+slot-filling approach as the English generator, covering common Malaysian legit (Shopee, Grab, Maybank, CIMB, Unifi, LHDN, KWSP, AirAsia) and scam patterns (account suspension, lottery wins, customs fees, fake loans, job scams, OTP scams), including both full formal-letter style and shorter SMS-style scam phrasing.

Also added a Bahasa Malaysia stopword list to `train_email_model.py`'s preprocessing step, kept separate from the English stopword list since both languages now coexist in training data.

**Result on Malay-language sanity checks:** 10/10 correct (previously, with zero Malay data, the model got correct answers somewhat by coincidence — matching on shared digits/URL patterns rather than real Malay understanding — and missed a legitimate Unifi bill notification as a false positive). One iteration was needed: an initial pass under-covered short-form, greeting-less scam phrasing (closer to how real scam texts read), which was fixed by adding more of that style to the templates.

**Known limitation:** still synthetic data, not real-world Malay scam samples. If you can get access to actual reported Malay-language scam emails (e.g. via a Cybersecurity Malaysia collaboration, as in your roadmap), replacing/supplementing the synthetic set with real examples would likely improve generalization further — synthetic templates, however varied, still have a "shape" the model could in theory learn to recognize as synthetic rather than the underlying scam pattern itself.
