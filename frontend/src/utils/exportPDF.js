/**
 * SentiGuard PDF Export Utility
 * Generates a clean HTML report and triggers browser print-to-PDF
 */

// ── Chart helpers (plain SVG — this report opens in a static print window,
//    not React, so no charting library is available) ──────────────────
function polarToCartesian(cx, cy, r, angleDeg) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function pieSliceSVG(cx, cy, r, startAngle, endAngle, color) {
  if (endAngle - startAngle >= 359.999) {
    // Full circle — arc math degenerates, draw directly as a circle
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`;
  }
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1;
  return `<path d="M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z" fill="${color}"/>`;
}

function generateRiskPieSVG(high, medium, low) {
  const total = high + medium + low;
  if (!total) return '';
  const cx = 110, cy = 110, r = 95;
  const segments = [
    { value: high, color: '#ef4444', label: 'High' },
    { value: medium, color: '#f59e0b', label: 'Medium' },
    { value: low, color: '#22c55e', label: 'Low' },
  ].filter(s => s.value > 0);

  let angle = 0;
  const slices = segments.map(s => {
    const sweep = (s.value / total) * 360;
    const svg = pieSliceSVG(cx, cy, r, angle, angle + sweep, s.color);
    angle += sweep;
    return svg;
  }).join('');

  const legend = segments.map(s => `
    <div style="display:flex;align-items:center;gap:6px;font-size:12px;color:#374151;">
      <span style="width:10px;height:10px;border-radius:3px;background:${s.color};display:inline-block;"></span>
      ${s.label}: ${s.value} (${Math.round((s.value/total)*100)}%)
    </div>`).join('');

  return `
    <div style="display:flex;align-items:center;gap:28px;padding:20px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;">
      <svg width="220" height="220" viewBox="0 0 220 220">${slices}</svg>
      <div style="display:flex;flex-direction:column;gap:8px;">${legend}</div>
    </div>`;
}

function generateBarChartSVG(data, title) {
  // data: [{label, value, color}]
  const max = Math.max(1, ...data.map(d => d.value));
  const barW = 70, gap = 30, chartH = 160, baseY = 190;
  const width = data.length * (barW + gap) + gap;
  const bars = data.map((d, i) => {
    const x = gap + i * (barW + gap);
    const h = (d.value / max) * chartH;
    const y = baseY - h;
    return `
      <rect x="${x}" y="${y.toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="4" fill="${d.color}"/>
      <text x="${x + barW/2}" y="${(y - 8).toFixed(1)}" font-size="13" font-weight="700" fill="#111827" text-anchor="middle">${d.value}</text>
      <text x="${x + barW/2}" y="${baseY + 18}" font-size="11" fill="#6b7280" text-anchor="middle">${d.label}</text>
    `;
  }).join('');
  return `
    <div style="padding:20px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;">
      <svg width="100%" height="220" viewBox="0 0 ${width} 220" preserveAspectRatio="xMidYMid meet">${bars}</svg>
    </div>`;
}

export function exportPDF(scanHistory, user, options = {}) {
  if (!scanHistory.length) return;

  const now = new Date().toLocaleString();
  const total = scanHistory.length;
  const high = scanHistory.filter(s => s.risk_level === 'HIGH').length;
  const medium = scanHistory.filter(s => s.risk_level === 'MEDIUM').length;
  const low = scanHistory.filter(s => s.risk_level === 'LOW').length;
  const avgScore = Math.round(scanHistory.reduce((a, s) => a + (s.risk_score || 0), 0) / total);

  const riskColor = { HIGH: '#ef4444', MEDIUM: '#f59e0b', LOW: '#22c55e' };
  const riskBg = { HIGH: '#fef2f2', MEDIUM: '#fffbeb', LOW: '#f0fdf4' };

  const charts = options.charts || [];
  let chartsHtml = '';
  if (charts.length) {
    const blocks = [];
    if (charts.includes('risk_pie')) {
      blocks.push(`<div><h3 style="font-size:13px;font-weight:700;color:#374151;margin-bottom:10px;">Risk Distribution</h3>${generateRiskPieSVG(high, medium, low)}</div>`);
    }
    if (charts.includes('risk_bar')) {
      const barData = [
        { label: 'High', value: high, color: '#ef4444' },
        { label: 'Medium', value: medium, color: '#f59e0b' },
        { label: 'Low', value: low, color: '#22c55e' },
      ];
      blocks.push(`<div><h3 style="font-size:13px;font-weight:700;color:#374151;margin-bottom:10px;">Risk Level Breakdown</h3>${generateBarChartSVG(barData)}</div>`);
    }
    if (charts.includes('category_bar')) {
      const categoryCounts = {};
      scanHistory.forEach(s => {
        const c = s.category || 'Unknown';
        categoryCounts[c] = (categoryCounts[c] || 0) + 1;
      });
      const catColors = { Legitimate: '#22c55e', Spam: '#f59e0b', Phishing: '#ef4444', Scam: '#dc2626', Suspicious: '#f97316', Unknown: '#9ca3af' };
      const catData = Object.entries(categoryCounts).map(([label, value]) => ({ label, value, color: catColors[label] || '#6366f1' }));
      blocks.push(`<div><h3 style="font-size:13px;font-weight:700;color:#374151;margin-bottom:10px;">Category Breakdown</h3>${generateBarChartSVG(catData)}</div>`);
    }
    chartsHtml = `
      <h2 style="font-size:16px;font-weight:700;margin-bottom:16px;color:#374151;">Visual Summary</h2>
      <div style="display:flex;flex-direction:column;gap:24px;margin-bottom:32px;">${blocks.join('')}</div>
    `;
  }

  const rows = scanHistory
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
      <path d="M22 3.5 L37 9.5 V20.5 C37 30.5 30.5 37.5 22 40.5 C13.5 37.5 7 30.5 7 20.5 V9.5 Z" fill="#4f46e5" opacity="0.18"/>
      <path d="M22 3.5 L37 9.5 V20.5 C37 30.5 30.5 37.5 22 40.5 C13.5 37.5 7 30.5 7 20.5 V9.5 Z" fill="none" stroke="#818cf8" stroke-width="1.6"/>
      <path d="M14.5 21.5 L20 27 L30.5 14.5" stroke="#34d399" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </svg>
  </div>
  <h1 style="font-size:26px;font-weight:800;color:#4f46e5;margin:0;">SentiGuard</h1>
</div>
      <p style="font-size:13px;color:#6b7280;">AI-Powered Scam &amp; Phishing Detection</p>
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

  ${chartsHtml}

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
    <p style="font-size:11px;color:#9ca3af;">Generated by SentiGuard — AI-Powered Scam &amp; Phishing Detection</p>
  </div>

</body>
</html>`;

  const win = window.open('', '_blank');
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 800);
}
