/**
 * SentiGuard CSV Export Utility
 * Exports scan history as a downloadable .csv file, in whatever
 * selection/order is passed in.
 */
function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportCSV(scanHistory, user) {
  if (!scanHistory.length) return;

  const headers = ['Subject', 'Sender', 'Category', 'Risk Level', 'Risk Score', 'Scanned At'];
  const lines = [headers.join(',')];

  scanHistory.forEach(s => {
    lines.push([
      csvEscape(s.subject || '(No Subject)'),
      csvEscape(s.sender || ''),
      csvEscape(s.category || ''),
      csvEscape(s.risk_level || ''),
      csvEscape(s.risk_score ?? ''),
      csvEscape(s.ts ? new Date(s.ts).toLocaleString() : ''),
    ].join(','));
  });

  const csvContent = lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `sentiguard-report-${dateStr}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
