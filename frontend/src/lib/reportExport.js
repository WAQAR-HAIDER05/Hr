/**
 * Client-side Excel / PDF / print for attendance & leave reports.
 * Header always includes company name, report title, period, and generation date.
 */
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function slugify(value) {
  return String(value || 'report')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'report'
}

export function buildReportMeta({
  companyName,
  title,
  periodLabel,
  generatedAt = new Date(),
  filterNotes = [],
} = {}) {
  const generatedLabel = generatedAt instanceof Date
    ? generatedAt.toLocaleString()
    : String(generatedAt || '')
  return {
    companyName: companyName || 'Company',
    title: title || 'Report',
    periodLabel: periodLabel || 'All dates',
    generatedLabel,
    filterNotes: (filterNotes || []).filter(Boolean),
  }
}

export function matrixFromColumns(columns, rows) {
  const headers = columns.map((col) => col.header)
  const body = (rows || []).map((row, rowIndex) => columns.map((col) => {
    try {
      const raw = typeof col.value === 'function' ? col.value(row, rowIndex) : row?.[col.key]
      if (raw == null || raw === '') return '—'
      return String(raw)
    } catch {
      return '—'
    }
  }))
  return { headers, body }
}

function metaLines(meta) {
  const lines = [
    meta.companyName,
    meta.title,
    `Period: ${meta.periodLabel}`,
    `Generated: ${meta.generatedLabel}`,
  ]
  for (const note of meta.filterNotes) lines.push(note)
  return lines
}

function fileBase(meta) {
  return `${slugify(meta.companyName)}-${slugify(meta.title)}-${new Date().toISOString().slice(0, 10)}`
}

/**
 * @param {{ meta: object, columns: Array<{header:string,key?:string,value?:Function}>, rows: object[], summaryRows?: Array<[string,string|number]> }} opts
 */
export function exportReportExcel({ meta, columns, rows, summaryRows = [] }) {
  const { headers, body } = matrixFromColumns(columns, rows)
  const sheetRows = []

  for (const line of metaLines(meta)) sheetRows.push([line])
  sheetRows.push([])

  if (summaryRows.length) {
    sheetRows.push(['Summary'])
    for (const [label, value] of summaryRows) sheetRows.push([label, value])
    sheetRows.push([])
  }

  sheetRows.push(headers)
  for (const row of body) sheetRows.push(row)

  const sheet = XLSX.utils.aoa_to_sheet(sheetRows)
  sheet['!cols'] = headers.map((header, index) => {
    const maxBody = body.reduce((max, row) => Math.max(max, String(row[index] || '').length), 0)
    const width = Math.min(40, Math.max(12, String(header).length + 2, maxBody + 2))
    return { wch: width }
  })

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Report')
  XLSX.writeFile(workbook, `${fileBase(meta)}.xlsx`)
}

/**
 * @param {{ meta: object, columns: Array, rows: object[], summaryRows?: Array<[string,string|number]> }} opts
 */
export function exportReportPdf({ meta, columns, rows, summaryRows = [] }) {
  const { headers, body } = matrixFromColumns(columns, rows)
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' })
  const margin = 40
  let y = margin

  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text(meta.companyName, margin, y)
  y += 18

  doc.setFontSize(12)
  doc.text(meta.title, margin, y)
  y += 16

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(`Period: ${meta.periodLabel}`, margin, y)
  y += 12
  doc.text(`Generated: ${meta.generatedLabel}`, margin, y)
  y += 12
  for (const note of meta.filterNotes) {
    doc.text(note, margin, y)
    y += 12
  }
  y += 6

  if (summaryRows.length) {
    autoTable(doc, {
      startY: y,
      head: [['Metric', 'Value']],
      body: summaryRows.map(([label, value]) => [String(label), String(value)]),
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [40, 40, 40] },
      margin: { left: margin, right: margin },
    })
    y = (doc.lastAutoTable?.finalY || y) + 14
  }

  autoTable(doc, {
    startY: y,
    head: [headers],
    body,
    styles: { fontSize: 7, cellPadding: 3, overflow: 'linebreak' },
    headStyles: { fillColor: [40, 40, 40] },
    margin: { left: margin, right: margin },
  })

  doc.save(`${fileBase(meta)}.pdf`)
}

/**
 * Print via a hidden iframe so browsers / embedded webviews do not block a pop-up.
 * @param {{ meta: object, columns: Array, rows: object[], summaryRows?: Array<[string,string|number]> }} opts
 */
export function printReport({ meta, columns, rows, summaryRows = [] }) {
  const { headers, body } = matrixFromColumns(columns, rows)

  const summaryHtml = summaryRows.length
    ? `<h2>Summary</h2>
      <table>
        <thead><tr><th>Metric</th><th>Value</th></tr></thead>
        <tbody>
          ${summaryRows.map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`).join('')}
        </tbody>
      </table>`
    : ''

  const tableHtml = `
    <table>
      <thead>
        <tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
      </thead>
      <tbody>
        ${body.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')
          || `<tr><td colspan="${headers.length || 1}">No matching records.</td></tr>`}
      </tbody>
    </table>`

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(meta.title)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 24px; font-size: 12px; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    h2 { font-size: 14px; margin: 20px 0 8px; }
    .meta { color: #444; margin: 0 0 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f3f3f3; font-weight: 600; }
    @media print {
      body { margin: 12px; }
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(meta.companyName)}</h1>
  <p class="meta"><strong>${escapeHtml(meta.title)}</strong></p>
  <p class="meta">Period: ${escapeHtml(meta.periodLabel)}</p>
  <p class="meta">Generated: ${escapeHtml(meta.generatedLabel)}</p>
  ${meta.filterNotes.map((note) => `<p class="meta">${escapeHtml(note)}</p>`).join('')}
  ${summaryHtml}
  <h2>Details</h2>
  ${tableHtml}
</body>
</html>`

  const existing = document.getElementById('report-print-frame')
  if (existing) existing.remove()

  const iframe = document.createElement('iframe')
  iframe.id = 'report-print-frame'
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.style.opacity = '0'
  iframe.style.pointerEvents = 'none'
  document.body.appendChild(iframe)

  const frameWindow = iframe.contentWindow
  const frameDocument = frameWindow?.document
  if (!frameWindow || !frameDocument) {
    iframe.remove()
    throw new Error('Could not open the print preview. Try Export PDF instead.')
  }

  frameDocument.open()
  frameDocument.write(html)
  frameDocument.close()

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.remove()
    }, 1000)
  }

  const triggerPrint = () => {
    try {
      frameWindow.focus()
      frameWindow.print()
    } finally {
      cleanup()
    }
  }

  // Give the iframe a tick to finish layout before printing
  if (frameDocument.readyState === 'complete') {
    setTimeout(triggerPrint, 50)
  } else {
    iframe.onload = () => setTimeout(triggerPrint, 50)
  }
}
