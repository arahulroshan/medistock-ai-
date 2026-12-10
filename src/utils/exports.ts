import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsvReport(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean>>
): void {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadPdfReport(
  title: string,
  subtitle: string,
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  summaryStats: Array<{ label: string; value: string }>
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  // Executive header band in deep emerald
  doc.setFillColor(5, 13, 11);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 78, 'F');

  doc.setTextColor(0, 255, 156);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(`MediStock AI — ${title}`, 36, 36);

  doc.setTextColor(145, 173, 160);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${subtitle}  |  Generated ${new Date().toLocaleString()}`, 36, 56);

  // Summary strip
  let xCursor = 36;
  const yStart = 98;
  summaryStats.slice(0, 4).forEach((stat) => {
    doc.setFillColor(13, 36, 29);
    doc.roundedRect(xCursor, yStart, 180, 44, 6, 6, 'F');
    doc.setTextColor(145, 173, 160);
    doc.setFontSize(8);
    doc.text(stat.label, xCursor + 10, yStart + 16);
    doc.setTextColor(0, 255, 156);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(stat.value, xCursor + 10, yStart + 33);
    xCursor += 192;
  });

  autoTable(doc, {
    startY: 158,
    head: [headers],
    body: rows.map((r) => r.map((cell) => String(cell ?? ''))),
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [32, 40, 36],
      lineColor: [215, 228, 222],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [7, 59, 50],
      textColor: [242, 255, 248],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [244, 249, 246],
    },
    margin: { left: 36, right: 36 },
  });

  doc.save(`${filename}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
