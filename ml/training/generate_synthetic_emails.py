#!/usr/bin/env python3
"""
SentiGuard synthetic email generator (v2)
──────────────────────────────────────────
Replaces the old 55-phrase-fragment "custom_legit/custom_scam" lists with
genuinely varied, full-structure emails (greeting + body + sign-off),
spanning both global modern email patterns and Malaysian-context services.

Generates emails by combining templates with randomized slot-fills (names,
amounts, dates, tracking numbers, sender domains) so the model sees real
variation instead of memorizing fixed phrases.

Run: python3 generate_synthetic_emails.py
Outputs: ml/data/synthetic_legit.csv, ml/data/synthetic_scam.csv
"""
import csv
import random
import os

random.seed(42)

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
os.makedirs(OUT_DIR, exist_ok=True)

FIRST_NAMES = ["Aiman", "Siti", "John", "Sarah", "Wei Ming", "Priya", "David",
               "Nurul", "Ahmad", "Lim", "Tan", "Farah", "Michael", "Aisyah", "Kevin"]
TRACKING = lambda: "".join(random.choices("ABCDEFGHJKLMNPQRSTUVWXYZ0123456789", k=10))
AMOUNT = lambda lo, hi: f"{random.randint(lo,hi):,}"
DATE_DAY = lambda: random.choice(["Monday","Tuesday","Wednesday","Thursday","Friday","next week","tomorrow"])
REF = lambda: "".join(random.choices("0123456789", k=8))
ORDER = lambda: "#" + "".join(random.choices("0123456789", k=6))

# ── LEGITIMATE EMAIL TEMPLATES (full structure, no urgency, no credential asks) ──
LEGIT_TEMPLATES = [
    # Shipping / e-commerce
    lambda: (
        f"Your Shopee order {ORDER()} has shipped",
        f"Hi {random.choice(FIRST_NAMES)},\n\nGood news! Your order {ORDER()} has been shipped and is "
        f"on its way. Estimated delivery: {DATE_DAY()}.\n\nTracking number: {TRACKING()}\n"
        f"You can track your parcel anytime in the Shopee app under My Orders.\n\nThanks for shopping with us,\nShopee Customer Care"
    ),
    lambda: (
        f"Lazada: Your parcel is out for delivery",
        f"Dear {random.choice(FIRST_NAMES)},\n\nYour Lazada parcel ({TRACKING()}) is out for delivery today. "
        f"Please ensure someone is available to receive it.\n\nIf you have any questions about your order, "
        f"visit the Lazada Help Center in the app.\n\nLazada Logistics"
    ),
    lambda: (
        f"Grab: Your ride receipt",
        f"Hi {random.choice(FIRST_NAMES)},\n\nThanks for riding with Grab. Here's your trip summary:\n"
        f"Fare: RM{AMOUNT(8,45)}\nDistance: {random.randint(2,25)} km\nPayment: GrabPay\n\n"
        f"Rate your driver in the app. See you next ride!\nGrab Malaysia"
    ),
    # Banking (legit notification style — no link pressure, no threats)
    lambda: (
        f"Maybank: Your e-statement is ready",
        f"Dear Valued Customer,\n\nYour Maybank account e-statement for the period ending {DATE_DAY()} "
        f"is now available. Log in to Maybank2u through the official app or website to view it.\n\n"
        f"This is an automated notification. Please do not reply to this email.\n\nMaybank"
    ),
    lambda: (
        f"CIMB Clicks: Fund transfer confirmation",
        f"Dear {random.choice(FIRST_NAMES)},\n\nYour fund transfer of RM{AMOUNT(50,5000)} to account ending "
        f"{random.randint(1000,9999)} was completed successfully on {DATE_DAY()}.\n\nReference number: {REF()}\n\n"
        f"If you did not authorise this transaction, please contact CIMB customer service directly using "
        f"the number on the back of your card.\n\nCIMB Bank"
    ),
    # Bills / subscriptions
    lambda: (
        f"Your Unifi bill for this month",
        f"Hi {random.choice(FIRST_NAMES)},\n\nYour Unifi bill of RM{AMOUNT(89,250)} has been generated for this "
        f"billing cycle. Payment will be auto-deducted on {DATE_DAY()} from your registered account.\n\n"
        f"View full billing details in the myunifi app.\n\nTM Unifi"
    ),
    lambda: (
        f"Netflix: Your payment was successful",
        f"Hi {random.choice(FIRST_NAMES)},\n\nThanks for being a Netflix member. We've successfully charged "
        f"RM{AMOUNT(17,55)} for your subscription this month. Your next billing date is in 30 days.\n\n"
        f"Manage your plan anytime in Account settings.\n\nThe Netflix Team"
    ),
    # Work / institution
    lambda: (
        f"Your leave request has been approved",
        f"Hi {random.choice(FIRST_NAMES)},\n\nYour leave request for {DATE_DAY()} has been approved by your "
        f"manager. This has been updated in the HR system automatically — no further action needed.\n\n"
        f"HR Department"
    ),
    lambda: (
        f"Exam timetable for this semester is posted",
        f"Dear Student,\n\nThe examination timetable for this semester has been posted on the student portal. "
        f"Please log in to check your exam dates and venues.\n\nAcademic Office"
    ),
    lambda: (
        f"LHDN: Acknowledgement of e-Filing submission",
        f"Dear Taxpayer,\n\nThis is to acknowledge that your income tax return (Form BE) was successfully "
        f"submitted via e-Filing on {DATE_DAY()}. Your acknowledgement number is {REF()}.\n\n"
        f"Please keep this email for your records. No payment or login link is required for this notice.\n\n"
        f"Inland Revenue Board of Malaysia (LHDN)"
    ),
    # Security notice that is genuinely legit (informational, no link pressure)
    lambda: (
        f"New sign-in to your account",
        f"Hi {random.choice(FIRST_NAMES)},\n\nWe noticed a new sign-in to your account from a new device on "
        f"{DATE_DAY()}. If this was you, no action is needed.\n\nIf you don't recognise this activity, you can "
        f"review your recent activity and change your password directly by going to your account settings "
        f"in the app — we won't ever ask you to click a link in an email to do this.\n\nAccount Security Team"
    ),
    # Travel
    lambda: (
        f"AirAsia: Your booking is confirmed",
        f"Dear {random.choice(FIRST_NAMES)},\n\nYour flight booking is confirmed. Booking reference: {REF()}.\n\n"
        f"Check in online 48 hours before departure via the AirAsia app or website. Safe travels!\n\nAirAsia"
    ),
    lambda: (
        f"Appointment confirmation",
        f"Hi {random.choice(FIRST_NAMES)},\n\nThis confirms your appointment on {DATE_DAY()}. Please bring your "
        f"IC and arrive 10 minutes early. To reschedule, call the clinic directly.\n\nFront Desk"
    ),
    lambda: (
        f"Your monthly newsletter from the team",
        f"Hi {random.choice(FIRST_NAMES)},\n\nHere's what's new this month: product updates, upcoming events, "
        f"and a few tips from our team. Read the full newsletter on our blog whenever you have time.\n\n"
        f"No action is needed — just thought you'd like to stay in the loop.\n\nThe Team"
    ),
    # Marketing / promotional legit (the kind models confuse with phishing
    # because of urgency-adjacent words like "limited time" and CTA links)
    lambda: (
        f"This weekend only: {random.randint(10,30)}% off your next order",
        f"Hi {random.choice(FIRST_NAMES)},\n\nTreat yourself this weekend — enjoy {random.randint(10,30)}% off "
        f"your next order, no code needed. Just shop as usual and the discount applies at checkout. "
        f"Offer ends Sunday night.\n\nSee what's new in the app.\n\nThe Store Team"
    ),
    lambda: (
        f"Your free trial ends in {random.randint(2,5)} days",
        f"Hi {random.choice(FIRST_NAMES)},\n\nJust a friendly reminder that your free trial ends in "
        f"{random.randint(2,5)} days. If you're enjoying the premium features, you can upgrade anytime from "
        f"your account settings — no pressure either way.\n\nThanks for trying us out,\nThe Product Team"
    ),
    lambda: (
        f"New feature: {random.choice(['Dark mode','Smart reminders','Quick search','Custom themes'])} is here",
        f"Hi {random.choice(FIRST_NAMES)},\n\nWe just shipped something we think you'll love: "
        f"{random.choice(['dark mode','smart reminders','quick search','custom themes'])}. Check it out next "
        f"time you open the app — it's already turned on for you.\n\nAs always, let us know what you think.\n\n"
        f"The Product Team"
    ),
    lambda: (
        f"Your subscription renews on {DATE_DAY()}",
        f"Hi {random.choice(FIRST_NAMES)},\n\nThis is a heads up that your subscription will renew automatically "
        f"on {DATE_DAY()}. You can review or change your billing preferences anytime in account settings — "
        f"no action needed if everything looks good.\n\nThanks for being with us,\nBilling Team"
    ),
    lambda: (
        f"We miss you! Here's {random.randint(10,25)}% off to come back",
        f"Hi {random.choice(FIRST_NAMES)},\n\nIt's been a while! As a thank you for being a past customer, "
        f"here's {random.randint(10,25)}% off your next purchase if you'd like to shop with us again. "
        f"Totally optional, just wanted to say hi.\n\nHope to see you again,\nThe Team"
    ),
    # Legit account-creation / email-verification flows — these legitimately
    # use words like "verify"/"account"/"confirm" that scam emails also use,
    # so the model needs real examples of the *legitimate* version too.
    lambda: (
        f"Confirm your email to finish creating your account",
        f"Hi {random.choice(FIRST_NAMES)},\n\nThanks for signing up! Please confirm your email address to "
        f"finish setting up your account. You can do this anytime from within the app under Settings > "
        f"Account, or by clicking the confirmation link we sent when you registered.\n\nWelcome aboard,\n"
        f"The Team"
    ),
    lambda: (
        f"Welcome! Please verify your email address",
        f"Hi {random.choice(FIRST_NAMES)},\n\nWelcome to the platform. To activate your new account, please "
        f"verify your email address using the link in this message. This helps us keep your account secure "
        f"and lets us send you important account notifications.\n\nIf you didn't create this account, you can "
        f"safely ignore this email.\n\nAccount Team"
    ),
    lambda: (
        f"Your password was changed successfully",
        f"Hi {random.choice(FIRST_NAMES)},\n\nThis confirms your account password was changed successfully on "
        f"{DATE_DAY()}. If you made this change, no further action is needed.\n\nIf you didn't request this "
        f"change, please secure your account by visiting your account settings directly through the app, "
        f"not through any link in an email.\n\nAccount Security"
    ),
    lambda: (
        f"Your account is ready to go",
        f"Hi {random.choice(FIRST_NAMES)},\n\nYour account has been successfully created and verified. "
        f"You're all set — log in anytime from the app or website to get started.\n\nThanks for joining,\n"
        f"The Team"
    ),
    lambda: (
        f"Create your {random.choice(['Crypto.com','Wise','Stripe','Notion','Figma'])} Account",
        f"Hi, please verify your email to finish creating your "
        f"{random.choice(['Crypto.com','Wise','Stripe','Notion','Figma'])} account. Click the button below.\n\n"
        f"This link is only valid for the next 24 hours. If you didn't request this, you can ignore this email.\n\n"
        f"Welcome,\nThe Team"
    ),
    lambda: (
        f"Confirm your email address",
        f"Hi {random.choice(FIRST_NAMES)},\n\nTo finish setting up your account, please confirm your email "
        f"address using the button below. This is a one-time step — once confirmed, you're ready to go.\n\n"
        f"Didn't sign up for this? No action needed, the account won't be activated without confirmation.\n\n"
        f"Account Team"
    ),
    lambda: (
        f"One more step to activate your account",
        f"Hi {random.choice(FIRST_NAMES)},\n\nThanks for registering! Click the button below to verify your "
        f"email and activate your account. It only takes a second.\n\nSee you inside,\nThe Team"
    ),
    # Explicit "click here" examples in clearly legitimate contexts — the
    # model was previously trained almost entirely on phishing examples of
    # this exact phrase, so it scored ANY email containing it as suspicious
    # regardless of context. These give the model real legit-side examples
    # of the same wording. See ml/README.md "Known limitations" for context.
    lambda: (
        f"Your order #{random.randint(100000,999999)} has shipped",
        f"Hi {random.choice(FIRST_NAMES)},\n\nGood news — your order has shipped and is on its way! "
        f"Click here to track your package: tracking is also available anytime from your order history.\n\n"
        f"Estimated delivery: {DATE_DAY()}.\n\nThanks for shopping with us,\nOrder Support"
    ),
    lambda: (
        f"Reset your password",
        f"Hi {random.choice(FIRST_NAMES)},\n\nWe received a request to reset your password. Click here to "
        f"choose a new one. This link expires in 1 hour and was sent because someone (hopefully you) "
        f"requested a password reset from the login page.\n\nIf you didn't request this, you can safely "
        f"ignore this email — your password won't be changed.\n\nAccount Security"
    ),
    lambda: (
        f"Your monthly newsletter is here",
        f"Hi {random.choice(FIRST_NAMES)},\n\nHere's what's new this month: product updates, community "
        f"highlights, and upcoming events. Click here to read the full newsletter on our blog.\n\n"
        f"Don't want these emails? Click here to unsubscribe anytime.\n\nThanks for reading,\nThe Team"
    ),
    lambda: (
        f"Your receipt from {random.choice(['Coffee House','City Parking','Riverside Cinema'])}",
        f"Hi {random.choice(FIRST_NAMES)},\n\nThanks for your purchase! Here's your digital receipt. "
        f"Click here to view the full itemized receipt online, or download a PDF copy for your records.\n\n"
        f"Questions about this charge? Click here to contact support.\n\nThanks,\nCustomer Service"
    ),
]

# ── SCAM / PHISHING TEMPLATES (urgency, credential harvesting, fake fees) ──
SCAM_TEMPLATES = [
    lambda: (
        "URGENT: Your Maybank account will be suspended",
        f"Dear Customer,\n\nWe detected unusual activity on your account. Your account will be suspended "
        f"within 24 hours unless you verify your details immediately.\n\nClick here to verify now: "
        f"http://maybank-secure-verify{random.randint(1,99)}.com/login\n\nFailure to act will result in "
        f"permanent account closure.\n\nMaybank Security Team"
    ),
    lambda: (
        f"Congratulations! You've won RM{AMOUNT(5000,100000)}",
        f"Dear Winner,\n\nYour mobile number has been selected in our anniversary lucky draw! You have won "
        f"RM{AMOUNT(5000,100000)}. To claim your prize, click the link below and submit your bank details "
        f"within 48 hours or the prize will be forfeited.\n\nhttp://claim-prize-now{random.randint(1,99)}.net\n\n"
        f"Promotions Team"
    ),
    lambda: (
        "LHDN: Unclaimed tax refund pending",
        f"Dear Taxpayer,\n\nOur records show you have an unclaimed tax refund of RM{AMOUNT(200,3000)}. "
        f"To receive your refund, please submit your bank account number and IC number through the secure "
        f"form here: http://lhdn-refund-claim.net/form\n\nThis offer expires in 24 hours.\n\nLHDN Processing Dept"
    ),
    lambda: (
        "KWSP/EPF: Suspicious withdrawal detected — verify now",
        f"Dear Member,\n\nA withdrawal request of RM{AMOUNT(1000,20000)} was detected on your EPF account. "
        f"If this was not you, verify your identity immediately by clicking here and entering your login "
        f"credentials: http://kwsp-verify-account.com/secure\n\nKWSP Security"
    ),
    lambda: (
        "Your parcel is held at customs — pay fee to release",
        f"Dear Customer,\n\nYour parcel ({TRACKING()}) is currently held at customs due to an outstanding "
        f"processing fee of RM{random.randint(5,50)}. Please make payment within 24 hours via the link below "
        f"or your parcel will be returned to sender.\n\nhttp://pos-malaysia-fee-payment.com/pay\n\n"
        f"Customs Clearance Dept"
    ),
    lambda: (
        "Final warning: Your account will be permanently deleted",
        f"Dear User,\n\nThis is your final warning. Your account will be permanently deleted in 12 hours due "
        f"to a policy violation. To prevent this, verify your email and password immediately at: "
        f"http://account-verify-secure{random.randint(1,99)}.com\n\nSupport Team"
    ),
    lambda: (
        "Microsoft Security Alert: Your computer is infected",
        f"WARNING: Our system has detected malware on your computer. Your personal files and banking "
        f"information may be at risk. Call our toll-free support line immediately at the number below or "
        f"download the security tool to remove the threat: http://microsoft-security-fix{random.randint(1,99)}.net\n\n"
        f"Microsoft Support"
    ),
    lambda: (
        "Easy work from home — earn RM5000/week guaranteed",
        f"Hi,\n\nWe're hiring! Earn RM{AMOUNT(3000,8000)} per week working from home, no experience needed. "
        f"Just like and share posts for {random.randint(2,4)} hours a day. Limited spots available — "
        f"register now and pay a small RM{random.randint(20,80)} registration fee to secure your spot: "
        f"http://easy-job-online{random.randint(1,99)}.com\n\nHR Recruiter"
    ),
    lambda: (
        "Crypto investment: Double your money in 7 days",
        f"Hi {random.choice(FIRST_NAMES)},\n\nJoin our exclusive crypto trading group and double your "
        f"investment in just 7 days, guaranteed. Limited spots — minimum deposit RM{AMOUNT(500,5000)}. "
        f"Click to register and start trading today: http://crypto-double-profit.net/join\n\n"
        f"Investment Advisor"
    ),
    lambda: (
        "Your PayPal account has been limited",
        f"Dear Customer,\n\nWe've limited your account due to unusual login activity. To restore full access, "
        f"please confirm your identity by providing your card details and password here: "
        f"http://paypal-restore-access{random.randint(1,99)}.com\n\nFailure to verify within 24 hours will "
        f"result in permanent suspension.\n\nPayPal Security"
    ),
    lambda: (
        "Outstanding traffic summon — pay now to avoid legal action",
        f"Dear Vehicle Owner,\n\nYou have an outstanding traffic summon of RM{random.randint(50,300)}. "
        f"Pay immediately via the link below to avoid legal action and vehicle seizure: "
        f"http://jpj-summon-payment{random.randint(1,99)}.com/pay\n\nJPJ Enforcement Unit"
    ),
    lambda: (
        "Your loan of RM50,000 has been pre-approved",
        f"Congratulations {random.choice(FIRST_NAMES)},\n\nYou have been pre-approved for a personal loan of "
        f"RM{AMOUNT(10000,80000)} with no documents required. Approval in 10 minutes! Click here to claim your "
        f"loan now: http://instant-loan-approval{random.randint(1,99)}.net\n\nLoan Officer"
    ),
    lambda: (
        "We've been trying to reach you about your car's extended warranty",
        f"This is a final notice regarding your vehicle's extended warranty. Coverage is about to expire. "
        f"Call now or click here to renew before it's too late: http://warranty-renew-now.com\n\n"
        f"Auto Warranty Services"
    ),
    lambda: (
        "Verify your identity to receive Bantuan Rakyat payment",
        f"Dear Recipient,\n\nYou are eligible to receive a Bantuan Rakyat cash assistance payment of "
        f"RM{random.randint(100,600)}. Submit your bank account details immediately to receive payment: "
        f"http://bantuan-rakyat-claim.net/verify\n\nMinistry of Finance (unofficial notice)"
    ),
    # Politely-worded scams without obvious "URGENT/click now" trigger words —
    # these are the harder, more realistic phishing style that slips past
    # keyword-only detection.
    lambda: (
        "Discrepancy noted in your recent account statement",
        f"Dear Valued Client,\n\nOur records indicate a discrepancy in your most recent account statement. "
        f"Kindly confirm your account information at your earliest convenience using the secure portal below "
        f"so we may resolve this matter: http://account-confirm-portal{random.randint(1,99)}.com\n\n"
        f"We appreciate your prompt attention to this.\n\nCustomer Relations"
    ),
    lambda: (
        "You have been selected for a loyalty reward",
        f"Good day {random.choice(FIRST_NAMES)},\n\nWe are pleased to inform you that you have been selected "
        f"for a special loyalty reward as a valued customer. To process your gift, please provide your "
        f"banking details through the form here: http://loyalty-reward-claim{random.randint(1,99)}.net\n\n"
        f"We look forward to your response.\n\nCustomer Appreciation Team"
    ),
    lambda: (
        "Routine security review — please re-confirm your credentials",
        f"Dear Member,\n\nAs part of our routine security review, we kindly request that you re-confirm your "
        f"login credentials via the link below to maintain uninterrupted access to your account: "
        f"http://secure-credential-confirm{random.randint(1,99)}.com\n\nThank you for your cooperation.\n\n"
        f"Account Services"
    ),
]


def build_rows(templates, label, multiplier):
    rows = []
    for _ in range(multiplier):
        for tmpl in templates:
            subject, body = tmpl()
            rows.append({"subject": subject, "body": body, "label": label})
    return rows


def main():
    # Each template fires `multiplier` times with fresh random slot-fills,
    # so we get real lexical variety rather than exact duplicates.
    legit_rows = build_rows(LEGIT_TEMPLATES, label=0, multiplier=25)   # ~25*15 = 375 unique-ish rows
    scam_rows  = build_rows(SCAM_TEMPLATES,  label=1, multiplier=25)   # ~25*14 = 350 unique-ish rows

    legit_path = os.path.join(OUT_DIR, "synthetic_legit.csv")
    scam_path  = os.path.join(OUT_DIR, "synthetic_scam.csv")

    with open(legit_path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["subject", "body", "label"])
        w.writeheader()
        w.writerows(legit_rows)

    with open(scam_path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["subject", "body", "label"])
        w.writeheader()
        w.writerows(scam_rows)

    print(f"Wrote {len(legit_rows)} synthetic legit emails -> {legit_path}")
    print(f"Wrote {len(scam_rows)} synthetic scam emails -> {scam_path}")


if __name__ == "__main__":
    main()
