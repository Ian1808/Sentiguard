"""
Shared bias/sanity smoke-test cases.
Used by train_email_model.py (informational, printed after training) and
validate_model.py (hard gate — CI fails the deploy if pass rate drops).
"""

SANITY_CHECKS = [
    # (text, expected_label)  0 = legit, 1 = scam/phishing
    ("Your package from Amazon has shipped and will arrive Thursday. Track it in the app.", 0),
    ("Thanks for your purchase! Your receipt is attached. Reply if you have questions.", 0),
    ("Reminder: your dentist appointment is tomorrow at 10am.", 0),
    ("Big savings this weekend! Get 20% off your next order, limited time only. Shop now.", 0),
    ("Hi there, just a friendly reminder that your free trial ends in 3 days. Upgrade now to keep your premium features.", 0),
    ("Your subscription renews soon. Manage your billing preferences anytime in your account settings.", 0),
    ("Please verify your email to finish creating your account. Click the button below.", 0),
    ("URGENT: verify your bank account now or it will be suspended within 24 hours. Click here.", 1),
    ("You have won a prize! Submit your bank details now to claim your reward.", 1),
    ("Your parcel is held at customs, pay a small fee immediately to release it.", 1),
    ("Dear valued client, our records indicate a discrepancy in your recent statement. Kindly confirm your account information at your earliest convenience using the secure link provided.", 1),
    ("As part of our routine security review, we kindly request that you re-confirm your login credentials via the link below to maintain uninterrupted access.", 1),
    # Malay-language checks
    ("Pesanan anda telah dihantar dan akan tiba esok. Sila jejak dalam aplikasi.", 0),
    ("Bil Unifi anda telah dijana. Bayaran akan ditolak secara automatik bulan ini.", 0),
    ("Tahniah! Anda telah memenangi RM50000. Hantar butiran bank anda sekarang untuk menuntut hadiah.", 1),
    ("AMARAN: akaun anda akan digantung dalam 24 jam melainkan anda sahkan butiran sekarang. Klik di sini.", 1),
]
