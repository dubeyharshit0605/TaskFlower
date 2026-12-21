import { format } from 'date-fns';
import { getStage, getStatusLabel, optionLabel, STAGES } from './jobStatus';

const COLUMNS = [
  ['Company', (j) => j.company],
  ['Role', (j) => j.role],
  ['Added', (j) => j.date],
  ['Status', (j) => getStatusLabel(j)],
  ['Opening', (j) => optionLabel('opening_type', j.opening_type)],
  ['Referral', (j) => optionLabel('referral', j.referral)],
  ['Shortlisted', (j) => optionLabel('shortlisted', j.shortlisted)],
  ['Interviews', (j) => optionLabel('interviews', j.interviews)],
  ['Result', (j) => optionLabel('selected', j.selected)],
  ['Interview at', (j) => (j.interview_at ? format(new Date(j.interview_at), 'yyyy-MM-dd HH:mm') : '')],
];

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv(jobs) {
  const esc = (v) => {
    let s = String(v ?? '');
    // Neutralise spreadsheet formula injection
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [
    [...COLUMNS.map(([h]) => h), 'URL', 'Notes'],
    ...jobs.map((j) => [...COLUMNS.map(([, f]) => f(j)), j.job_url ?? '', j.notes ?? '']),
  ];
  download(new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' }), `applications-${format(new Date(), 'yyyy-MM-dd')}.csv`);
}

export async function exportPdf(jobs) {
  // Loaded on demand: jsPDF is large and only needed here
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold').setFontSize(18).text('Job Applications', 14, 18);
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(110)
    .text(`Generated ${format(new Date(), 'PPP')}`, 14, 25);

  const counts = STAGES.map((s) => `${s.label}: ${jobs.filter((j) => getStage(j) === s.id).length}`).join('   ');
  doc.text(`${jobs.length} applications   ${counts}`, 14, 31, { maxWidth: w - 28 });

  autoTable(doc, {
    startY: 37,
    head: [COLUMNS.map(([h]) => h)],
    body: jobs.map((j) => COLUMNS.map(([, f]) => f(j))),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [244, 63, 94] },
    alternateRowStyles: { fillColor: [248, 248, 250] },
  });
  doc.save(`applications-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
}
