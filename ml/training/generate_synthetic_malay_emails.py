#!/usr/bin/env python3
"""
SentiGuard synthetic Malay-language email generator
──────────────────────────────────────────────────────
The model currently has zero Bahasa Malaysia training data — its TF-IDF
vocabulary doesn't know Malay words at all, so a scam written in Malay
("Tahniah! Anda telah memenangi...") gets no real signal from the model
beyond whatever English words/URLs happen to be mixed in.

This generates full-structure Malay emails (legit + scam) the same way
generate_synthetic_emails.py does for English — template + slot-filling
for genuine variety, not fixed repeated phrases.

Run: python3 generate_synthetic_malay_emails.py
Outputs: ml/data/synthetic_legit_ms.csv, ml/data/synthetic_scam_ms.csv
"""
import csv
import random
import os

random.seed(43)

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
os.makedirs(OUT_DIR, exist_ok=True)

NAMA = ["Ahmad", "Siti", "Wei Ming", "Aisyah", "Razak", "Farah", "Kumar", "Nurul",
        "Hafiz", "Mei Ling", "Azman", "Suresh", "Aina", "Faizal", "Priya"]
TRACKING = lambda: "".join(random.choices("ABCDEFGHJKLMNPQRSTUVWXYZ0123456789", k=10))
AMOUNT   = lambda lo, hi: f"{random.randint(lo,hi):,}"
HARI     = lambda: random.choice(["Isnin","Selasa","Rabu","Khamis","Jumaat","minggu depan","esok"])
RUJUKAN  = lambda: "".join(random.choices("0123456789", k=8))
PESANAN  = lambda: "#" + "".join(random.choices("0123456789", k=6))

# ── EMEL SAH (LEGIT) ───────────────────────────────────────────
LEGIT_TEMPLATES_MS = [
    lambda: (
        f"Pesanan Shopee anda {PESANAN()} telah dihantar",
        f"Hai {random.choice(NAMA)},\n\nBerita baik! Pesanan anda {PESANAN()} telah dihantar dan akan tiba pada "
        f"{HARI()}.\n\nNombor penjejakan: {TRACKING()}\nAnda boleh menjejak bungkusan anda di dalam aplikasi "
        f"Shopee bawah Pesanan Saya.\n\nTerima kasih kerana membeli-belah dengan kami,\nPasukan Shopee"
    ),
    lambda: (
        f"Resit perjalanan Grab anda",
        f"Hai {random.choice(NAMA)},\n\nTerima kasih kerana menggunakan Grab. Berikut ringkasan perjalanan anda:\n"
        f"Tambang: RM{AMOUNT(8,45)}\nJarak: {random.randint(2,25)} km\nPembayaran: GrabPay\n\n"
        f"Sila nilaikan pemandu anda di dalam aplikasi.\nGrab Malaysia"
    ),
    lambda: (
        f"Maybank: Penyata e-mel anda telah sedia",
        f"Pelanggan Yang Dihormati,\n\nPenyata e-mel akaun Maybank anda bagi tempoh berakhir {HARI()} kini telah "
        f"tersedia. Log masuk ke Maybank2u melalui aplikasi atau laman web rasmi untuk melihatnya.\n\n"
        f"Ini adalah notifikasi automatik. Sila jangan balas e-mel ini.\n\nMaybank"
    ),
    lambda: (
        f"CIMB Clicks: Pengesahan pemindahan wang",
        f"{random.choice(NAMA)} yang dihormati,\n\nPemindahan wang sebanyak RM{AMOUNT(50,5000)} ke akaun berakhir "
        f"{random.randint(1000,9999)} telah berjaya disiapkan pada {HARI()}.\n\nNombor rujukan: {RUJUKAN()}\n\n"
        f"Jika anda tidak membuat transaksi ini, sila hubungi terus perkhidmatan pelanggan CIMB menggunakan "
        f"nombor di belakang kad anda.\n\nCIMB Bank"
    ),
    lambda: (
        f"Bil Unifi anda bulan ini",
        f"Hai {random.choice(NAMA)},\n\nBil Unifi anda sebanyak RM{AMOUNT(89,250)} telah dijana untuk kitaran "
        f"bil ini. Bayaran akan ditolak secara automatik pada {HARI()} daripada akaun berdaftar anda.\n\n"
        f"Lihat butiran penuh bil dalam aplikasi myunifi.\n\nTM Unifi"
    ),
    lambda: (
        f"Permohonan cuti anda telah diluluskan",
        f"Hai {random.choice(NAMA)},\n\nPermohonan cuti anda untuk {HARI()} telah diluluskan oleh penyelia anda. "
        f"Ini telah dikemas kini secara automatik dalam sistem HR — tidak perlu sebarang tindakan lanjut.\n\n"
        f"Jabatan Sumber Manusia"
    ),
    lambda: (
        f"LHDN: Pengakuan penerimaan penyerahan e-Filing",
        f"Pembayar Cukai Yang Dihormati,\n\nIni untuk mengesahkan bahawa penyata cukai pendapatan anda (Borang BE) "
        f"telah berjaya diserahkan melalui e-Filing pada {HARI()}. Nombor pengakuan anda ialah {RUJUKAN()}.\n\n"
        f"Sila simpan e-mel ini untuk rekod anda. Tidak diperlukan sebarang bayaran atau pautan log masuk untuk "
        f"notis ini.\n\nLembaga Hasil Dalam Negeri Malaysia (LHDN)"
    ),
    lambda: (
        f"KWSP: Penyata caruman anda telah dikemas kini",
        f"Ahli Yang Dihormati,\n\nPenyata caruman KWSP anda bagi suku tahun ini telah dikemas kini. Log masuk ke "
        f"i-Akaun untuk melihat butiran penuh caruman anda.\n\nIni adalah notifikasi automatik.\n\nKWSP"
    ),
    lambda: (
        f"Pengesahan tempahan AirAsia",
        f"{random.choice(NAMA)} yang dihormati,\n\nTempahan penerbangan anda telah disahkan. Rujukan tempahan: "
        f"{RUJUKAN()}.\n\nSila daftar masuk dalam talian 48 jam sebelum berlepas melalui aplikasi atau laman web "
        f"AirAsia. Selamat menjalani perjalanan!\n\nAirAsia"
    ),
    lambda: (
        f"Sahkan e-mel anda untuk lengkapkan akaun",
        f"Hai {random.choice(NAMA)},\n\nTerima kasih kerana mendaftar! Sila sahkan alamat e-mel anda untuk "
        f"melengkapkan penyediaan akaun anda. Anda boleh lakukan ini pada bila-bila masa dalam aplikasi di bawah "
        f"Tetapan > Akaun.\n\nSelamat datang,\nPasukan Kami"
    ),
    lambda: (
        f"Peringatan: Temujanji anda esok",
        f"Hai {random.choice(NAMA)},\n\nIni adalah peringatan mesra bahawa temujanji anda dijadualkan pada "
        f"{HARI()}. Sila bawa kad pengenalan dan tiba 10 minit lebih awal. Untuk menjadualkan semula, sila "
        f"hubungi klinik secara terus.\n\nKaunter Hadapan"
    ),
]

# ── EMEL SKAM/PENIPUAN ──────────────────────────────────────────
SCAM_TEMPLATES_MS = [
    lambda: (
        "AMARAN: Akaun Maybank anda akan digantung",
        f"Pelanggan Yang Dihormati,\n\nKami mengesan aktiviti luar biasa pada akaun anda. Akaun anda akan "
        f"digantung dalam masa 24 jam melainkan anda mengesahkan butiran anda dengan segera.\n\nKlik di sini "
        f"untuk sahkan sekarang: http://maybank-sahkan-akaun{random.randint(1,99)}.com/login\n\nKegagalan "
        f"bertindak akan menyebabkan penutupan akaun secara kekal.\n\nPasukan Keselamatan Maybank"
    ),
    lambda: (
        f"Tahniah! Anda telah memenangi RM{AMOUNT(5000,100000)}",
        f"Pemenang Yang Dihormati,\n\nNombor telefon anda telah dipilih dalam cabutan bertuah ulang tahun kami! "
        f"Anda telah memenangi RM{AMOUNT(5000,100000)}. Untuk menuntut hadiah anda, klik pautan di bawah dan "
        f"hantar butiran bank anda dalam masa 48 jam atau hadiah akan dilucuthak.\n\n"
        f"http://tuntut-hadiah-sekarang{random.randint(1,99)}.net\n\nPasukan Promosi"
    ),
    lambda: (
        "LHDN: Bayaran balik cukai belum dituntut",
        f"Pembayar Cukai Yang Dihormati,\n\nRekod kami menunjukkan anda mempunyai bayaran balik cukai yang belum "
        f"dituntut sebanyak RM{AMOUNT(200,3000)}. Untuk menerima bayaran balik anda, sila hantar nombor akaun "
        f"bank dan nombor kad pengenalan anda melalui borang selamat di sini: "
        f"http://lhdn-tuntutan-bayaran-balik.net/borang\n\nTawaran ini tamat dalam 24 jam.\n\n"
        f"Bahagian Pemprosesan LHDN"
    ),
    lambda: (
        "KWSP: Pengeluaran mencurigakan dikesan — sahkan sekarang",
        f"Ahli Yang Dihormati,\n\nPermintaan pengeluaran sebanyak RM{AMOUNT(1000,20000)} telah dikesan pada "
        f"akaun KWSP anda. Jika ini bukan anda, sahkan identiti anda dengan segera dengan klik di sini dan "
        f"masukkan kelayakan log masuk anda: http://kwsp-sahkan-akaun.com/secure\n\nKeselamatan KWSP"
    ),
    lambda: (
        "Bungkusan anda ditahan di kastam — bayar yuran untuk lepaskan",
        f"Pelanggan Yang Dihormati,\n\nBungkusan anda ({TRACKING()}) kini ditahan di kastam disebabkan yuran "
        f"pemprosesan tertunggak sebanyak RM{random.randint(5,50)}. Sila buat bayaran dalam masa 24 jam melalui "
        f"pautan di bawah atau bungkusan anda akan dikembalikan kepada penghantar.\n\n"
        f"http://pos-malaysia-bayaran-yuran.com/bayar\n\nJabatan Kastam"
    ),
    lambda: (
        "Sahkan identiti anda untuk terima bayaran Bantuan Rakyat",
        f"Penerima Yang Dihormati,\n\nAnda layak menerima bayaran bantuan tunai Bantuan Rakyat sebanyak "
        f"RM{random.randint(100,600)}. Hantar butiran akaun bank anda dengan segera untuk menerima bayaran: "
        f"http://bantuan-rakyat-tuntutan.net/sahkan\n\nKementerian Kewangan (notis tidak rasmi)"
    ),
    lambda: (
        "Saman trafik tertunggak — bayar sekarang untuk elak tindakan undang-undang",
        f"Pemilik Kenderaan Yang Dihormati,\n\nAnda mempunyai saman trafik tertunggak sebanyak "
        f"RM{random.randint(50,300)}. Bayar dengan segera melalui pautan di bawah untuk mengelakkan tindakan "
        f"undang-undang dan rampasan kenderaan: http://jpj-bayaran-saman{random.randint(1,99)}.com/bayar\n\n"
        f"Unit Penguatkuasaan JPJ"
    ),
    lambda: (
        "Pinjaman RM50,000 anda telah pra-diluluskan",
        f"Tahniah {random.choice(NAMA)},\n\nAnda telah pra-diluluskan untuk pinjaman peribadi sebanyak "
        f"RM{AMOUNT(10000,80000)} tanpa dokumen diperlukan. Kelulusan dalam 10 minit! Klik di sini untuk "
        f"tuntut pinjaman anda sekarang: http://pinjaman-segera-diluluskan{random.randint(1,99)}.net\n\n"
        f"Pegawai Pinjaman"
    ),
    lambda: (
        "Kerja mudah dari rumah — jana RM5000/minggu dijamin",
        f"Hai,\n\nKami sedang mengambil pekerja! Jana RM{AMOUNT(3000,8000)} seminggu bekerja dari rumah, tanpa "
        f"pengalaman diperlukan. Hanya like dan share post selama {random.randint(2,4)} jam sehari. Tempat "
        f"terhad — daftar sekarang dan bayar yuran pendaftaran kecil RM{random.randint(20,80)} untuk pastikan "
        f"tempat anda: http://kerja-mudah-online{random.randint(1,99)}.com\n\nPerekrut HR"
    ),
    lambda: (
        "Akaun anda akan dipadam secara kekal",
        f"Pengguna Yang Dihormati,\n\nIni adalah amaran terakhir. Akaun anda akan dipadam secara kekal dalam "
        f"masa 12 jam disebabkan pelanggaran polisi. Untuk mengelakkan ini, sahkan e-mel dan kata laluan anda "
        f"dengan segera di: http://sahkan-akaun-selamat{random.randint(1,99)}.com\n\nPasukan Sokongan"
    ),
    # Shorter, greeting-less scam variants — closer to how real scam
    # SMS/emails actually read (urgency up front, no formal letter structure)
    lambda: (
        "AMARAN AKAUN",
        f"AMARAN: Akaun anda akan digantung dalam {random.randint(1,24)} jam melainkan anda sahkan butiran "
        f"sekarang. Klik di sini: http://sahkan-segera{random.randint(1,99)}.com"
    ),
    lambda: (
        "Pengeluaran tidak sah dikesan",
        f"Pengeluaran tidak sah sebanyak RM{AMOUNT(500,15000)} dikesan pada akaun anda. Sahkan sekarang untuk "
        f"halang transaksi: http://halang-transaksi{random.randint(1,99)}.net"
    ),
    lambda: (
        "Bayaran tertunggak — tindakan segera diperlukan",
        f"Bayaran tertunggak RM{random.randint(20,200)} dikesan. Bayar sekarang untuk elak penggantungan "
        f"perkhidmatan: http://bayar-segera{random.randint(1,99)}.com/bayar"
    ),
    lambda: (
        "Sahkan OTP anda dengan segera",
        f"Kod OTP anda telah dijana untuk transaksi bernilai RM{AMOUNT(100,9000)}. Jika ini bukan anda, klik "
        f"di sini untuk batalkan dengan segera: http://batal-otp{random.randint(1,99)}.com"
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
    legit_rows = build_rows(LEGIT_TEMPLATES_MS, label=0, multiplier=25)
    scam_rows  = build_rows(SCAM_TEMPLATES_MS,  label=1, multiplier=25)

    legit_path = os.path.join(OUT_DIR, "synthetic_legit_ms.csv")
    scam_path  = os.path.join(OUT_DIR, "synthetic_scam_ms.csv")

    with open(legit_path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["subject", "body", "label"])
        w.writeheader()
        w.writerows(legit_rows)

    with open(scam_path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["subject", "body", "label"])
        w.writeheader()
        w.writerows(scam_rows)

    print(f"Wrote {len(legit_rows)} synthetic Malay legit emails -> {legit_path}")
    print(f"Wrote {len(scam_rows)} synthetic Malay scam emails -> {scam_path}")


if __name__ == "__main__":
    main()
