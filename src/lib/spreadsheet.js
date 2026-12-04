/**
 * Local browser spreadsheet parser — parses CSV / TSV / semicolon-delimited
 * text files via FileReader without any server calls.
 * Binary Excel (.xlsx/.xls) files are rejected with a clear Arabic message
 * directing the user to save as CSV or paste directly from Excel.
 */

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB

export const spreadsheet = { read: readSpreadsheet }

function makeError(message) {
  const err = new Error(message)
  err.say = message
  return err
}

function readAsText(file) {
  if (typeof file.text === 'function') return file.text()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(makeError('تعذّر قراءة الملف'))
    reader.readAsText(file, 'utf-8')
  })
}

async function isBinaryExcel(file) {
  const name = String(file?.name || '').toLowerCase()
  if (/\.(xlsx|xls|xlsm|xlsb)$/i.test(name)) return true
  if (typeof file.slice === 'function') {
    try {
      const buf = await file.slice(0, 4).arrayBuffer()
      const b = new Uint8Array(buf)
      // ZIP (xlsx): 50 4B 03 04 | OLE2 (xls): D0 CF 11 E0
      if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return true
      if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return true
    } catch { /* ignore */ }
  }
  return false
}

function detectDelimiter(sample) {
  const firstLine = sample.split(/\r?\n/)[0] || ''
  const counts = {
    '\t': (firstLine.match(/\t/g) || []).length,
    ';': (firstLine.match(/;/g) || []).length,
    ',': (firstLine.match(/,/g) || []).length,
  }
  if (counts['\t'] >= counts[';'] && counts['\t'] >= counts[','] && counts['\t'] > 0) return '\t'
  if (counts[';'] > counts[',']) return ';'
  return ','
}

function parseDelimited(text, delimiter) {
  const rows = []
  let row = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1
      row.push(cell.trim())
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      cell = ''
    } else if (ch === '\n') {
      row.push(cell.trim())
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }

  row.push(cell.trim())
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}

/**
 * Parse an uploaded CSV/TSV file locally into `{ columns, rows, rowCount }`.
 *
 * @param {File|Blob} file
 * @param {object} [options]
 * @param {boolean} [options.header=true]
 */
export async function readSpreadsheet(file, options = {}) {
  if (!file) throw makeError('لم يتم اختيار أي ملف')
  if (typeof file.size === 'number' && file.size === 0) throw makeError('الملف المختار فارغ')
  if (typeof file.size === 'number' && file.size > MAX_FILE_SIZE) {
    throw makeError('حجم الملف يتجاوز الحد المسموح (10 ميجابايت)')
  }

  if (await isBinaryExcel(file)) {
    throw makeError(
      'ملفات Excel الثنائية (.xlsx / .xls) غير مدعومة في الوضع المحلي — احفظ الملف بصيغة CSV (UTF-8) أو انسخ الصفوف والصقها مباشرة من Excel',
    )
  }

  const raw = await readAsText(file)
  const text = raw.replace(/^\uFEFF/, '')
  if (!text.trim()) throw makeError('الملف لا يحتوي على صفوف')

  const delimiter = detectDelimiter(text)
  const matrix = parseDelimited(text, delimiter)
  if (!matrix.length) throw makeError('الملف لا يحتوي على صفوف')

  if (options.header === false) {
    return {
      columns: [],
      rows: matrix,
      rowCount: matrix.length,
    }
  }

  const rawHeaders = matrix[0]
  const columns = rawHeaders.map((h, idx) => h || `عمود_${idx + 1}`)
  const dataRows = matrix.slice(1).map((cells) => {
    const obj = {}
    columns.forEach((col, idx) => {
      obj[col] = cells[idx] ?? ''
    })
    return obj
  })

  return {
    columns,
    rows: dataRows,
    rowCount: dataRows.length,
  }
}

export default spreadsheet
