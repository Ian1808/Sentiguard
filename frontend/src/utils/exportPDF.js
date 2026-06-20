/**
 * SentiGuard PDF Export Utility
 * Generates a clean HTML report and triggers browser print-to-PDF
 */
export function exportPDF(scanHistory, user) {
  if (!scanHistory.length) return;

  const now = new Date().toLocaleString();
  const total = scanHistory.length;
  const high = scanHistory.filter(s => s.risk_level === 'HIGH').length;
  const medium = scanHistory.filter(s => s.risk_level === 'MEDIUM').length;
  const low = scanHistory.filter(s => s.risk_level === 'LOW').length;
  const avgScore = Math.round(scanHistory.reduce((a, s) => a + (s.risk_score || 0), 0) / total);

  const riskColor = { HIGH: '#ef4444', MEDIUM: '#f59e0b', LOW: '#22c55e' };
  const riskBg = { HIGH: '#fef2f2', MEDIUM: '#fffbeb', LOW: '#f0fdf4' };

  const rows = [...scanHistory]
    .sort((a, b) => b.ts - a.ts)
    .map(s => `
      <tr style="border-bottom:1px solid #e5e7eb;">
        <td style="padding:10px 12px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;">${s.subject || '(No Subject)'}</td>
        <td style="padding:10px 12px;font-size:12px;color:#6b7280;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${s.sender || ''}</td>
        <td style="padding:10px 12px;font-size:12px;">${s.category || ''}</td>
        <td style="padding:10px 12px;">
          <span style="background:${riskBg[s.risk_level]};color:${riskColor[s.risk_level]};padding:3px 10px;border-radius:99px;font-size:11px;font-weight:700;">
            ${s.risk_level}
          </span>
        </td>
        <td style="padding:10px 12px;font-weight:700;color:${riskColor[s.risk_level]};font-size:13px;">${s.risk_score}/100</td>
        <td style="padding:10px 12px;font-size:12px;color:#6b7280;">${new Date(s.ts).toLocaleString()}</td>
      </tr>
    `).join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>SentiGuard Security Report</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; background: #fff; }
    @media print { body { -webkit-print-color-adjust: exact; } }
  </style>
</head>
<body style="padding:40px;">

  <!-- Header -->
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:32px;padding-bottom:20px;border-bottom:3px solid #4f46e5;">
    <div>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:4px;">
  <div style="width:42px;height:42px;background:#1e1b4b;border-radius:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
    <svg width="26" height="26" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="22" cy="22" r="20" stroke="#6366f1" stroke-width="0.8" stroke-dasharray="3 5" opacity="0.5"/>
      <circle cx="22" cy="22" r="15" stroke="#6366f1" stroke-width="0.5" stroke-dasharray="1 5" opacity="0.3"/>
      <path d="M10 22 Q22 12 34 22 Q22 32 10 22Z" fill="none" stroke="#a5b4fc" stroke-width="1.5"/>
      <circle cx="22" cy="22" r="6" fill="#4f46e5" stroke="#818cf8" stroke-width="1"/>
      <circle cx="22" cy="22" r="2.5" fill="#1e1b4b"/>
      <circle cx="24" cy="20" r="1.2" fill="#e0e7ff" opacity="0.85"/>
      <circle cx="29" cy="15" r="1.5" fill="#34d399" opacity="0.9"/>
    </svg>
  </div>
  <h1 style="font-size:26px;font-weight:800;color:#4f46e5;margin:0;">SentiGuard</h1>
</div>
      <p style="font-size:13px;color:#6b7280;">AI-Powered Gmail Scam & Phishing Detection System</p>
    </div>
    <div style="text-align:right;">
      <p style="font-size:13px;font-weight:600;">Security Report</p>
      <p style="font-size:12px;color:#6b7280;">${user?.email || ''}</p>
      <p style="font-size:12px;color:#6b7280;">Generated: ${now}</p>
    </div>
  </div>

  <!-- Summary cards -->
  <h2 style="font-size:16px;font-weight:700;margin-bottom:16px;color:#374151;">Executive Summary</h2>
  <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:14px;margin-bottom:32px;">
    ${[
      { label: 'Total Scanned', value: total, color: '#4f46e5', bg: '#eef2ff' },
      { label: 'High Risk', value: high, color: '#ef4444', bg: '#fef2f2' },
      { label: 'Medium Risk', value: medium, color: '#f59e0b', bg: '#fffbeb' },
      { label: 'Clean', value: low, color: '#22c55e', bg: '#f0fdf4' },
      { label: 'Avg Score', value: avgScore, color: '#6366f1', bg: '#f5f3ff' },
    ].map(c => `
      <div style="background:${c.bg};border-radius:10px;padding:16px;text-align:center;">
        <div style="font-size:26px;font-weight:800;color:${c.color};">${c.value}</div>
        <div style="font-size:11px;color:#6b7280;margin-top:4px;font-weight:600;">${c.label}</div>
      </div>
    `).join('')}
  </div>

  <!-- Threat breakdown -->
  <h2 style="font-size:16px;font-weight:700;margin-bottom:12px;color:#374151;">Threat Analysis</h2>
  <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:20px;margin-bottom:32px;">
    <p style="font-size:13px;color:#374151;line-height:1.7;">
      Out of <strong>${total}</strong> scanned emails, <strong style="color:#ef4444;">${high} were classified as High Risk</strong>,
      <strong style="color:#f59e0b;"> ${medium} as Medium Risk</strong>, and
      <strong style="color:#22c55e;"> ${low} appear legitimate</strong>.
      The average threat score across all scanned emails is <strong>${avgScore}/100</strong>.
      ${high > 0 ? `<br/><br/>⚠️ <strong>Action Required:</strong> ${high} email(s) with HIGH risk detected. These should be reported as phishing and deleted immediately.` : '<br/><br/>✅ No critical threats detected in the current scan batch.'}
    </p>
  </div>

  <!-- Detailed scan table -->
  <h2 style="font-size:16px;font-weight:700;margin-bottom:12px;color:#374151;">Detailed Scan Results</h2>
  <table style="width:100%;border-collapse:collapse;font-family:inherit;">
    <thead>
      <tr style="background:#f3f4f6;">
        <th style="padding:10px 12px;text-align:left;font-size:11px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Subject</th>
        <th style="padding:10px 12px;text-align:left;font-size:11px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Sender</th>
        <th style="padding:10px 12px;text-align:left;font-size:11px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Category</th>
        <th style="padding:10px 12px;text-align:left;font-size:11px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Risk</th>
        <th style="padding:10px 12px;text-align:left;font-size:11px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Score</th>
        <th style="padding:10px 12px;text-align:left;font-size:11px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Scanned At</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <!-- Footer -->
  <div style="margin-top:40px;padding-top:20px;border-top:1px solid #e5e7eb;display:flex;justify-content:space-between;align-items:center;">
    <p style="font-size:11px;color:#9ca3af;">Generated by SentiGuard — AI-Powered Gmail Security System</p>
    <p style="font-size:11px;color:#9ca3af;">FYP Project by Wong Yee Hang (TP067111) · APU</p>
  </div>

</body>
</html>`;

  const win = window.open('', '_blank');
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 800);
}
