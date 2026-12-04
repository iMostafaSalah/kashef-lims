/**
 * Local document export adapter — offline replacement for server-side docs API.
 * - Tabular exports (`xlsx`) generate UTF-8 BOM CSV Blobs locally so Arabic
 *   opens cleanly in Excel without external servers.
 * - `pdfFromElement` delegates to local browser printing (`src/lib/print.js`).
 * - Server-only binary formats (`pdf` from JSON spec, `pptx`, `docx`) fail
 *   gracefully with a clear Arabic offline message.
 */

import { print } from './print'

function makeOfflineError(message) {
  const err = new Error(message)
  err.say = message
  err.code = 'OFFLINE_UNSUPPORTED'
  return err
}

function csvCell(value) {
  const s = value == null ? '' : String(value)
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function buildCsvFromSheets(sheets = []) {
  const parts = []
  sheets.forEach((sheet, idx) => {
    const cols = Array.isArray(sheet?.columns) ? sheet.columns : []
    const rows = Array.isArray(sheet?.rows) ? sheet.rows : []
    if (idx > 0) parts.push('')
    if (sheets.length > 1 && sheet?.name) parts.push(csvCell(sheet.name))
    if (cols.length) {
      parts.push(cols.map((c) => csvCell(c?.header ?? c?.key ?? '')).join(','))
    }
    for (const r of rows) {
      if (Array.isArray(r)) {
        parts.push(r.map(csvCell).join(','))
      } else if (r && typeof r === 'object') {
        const keys = cols.length ? cols.map((c) => c.key) : Object.keys(r)
        parts.push(keys.map((k) => csvCell(r[k])).join(','))
      }
    }
  })
  return '\uFEFF' + parts.join('\r\n')
}

export const docs = {
  async pdf() {
    throw makeOfflineError('تصدير PDF من الخادم غير متاح في الوضع المحلي — استخدم زر الطباعة / حفظ كـ PDF')
  },

  async pdfFromElement(elOrRef, options = {}) {
    await print.printElement(elOrRef, options)
    return {
      printed: true,
      filename: options.filename || 'document.pdf',
      sizeBytes: 0,
    }
  },

  async pptx() {
    throw makeOfflineError('تصدير PowerPoint غير متاح في الوضع المحلي')
  },

  async docx() {
    throw makeOfflineError('تصدير Word غير متاح في الوضع المحلي')
  },

  async xlsx(spec = {}, options = {}) {
    const csv = buildCsvFromSheets(spec?.sheets || [])
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const rawName = options.filename || 'export.csv'
    const filename = /\.xlsx$/i.test(rawName) ? rawName.replace(/\.xlsx$/i, '.csv') : rawName
    return {
      blob,
      ext: 'csv',
      mimeType: 'text/csv;charset=utf-8',
      filename,
      sizeBytes: blob.size,
    }
  },
}

export default docs
