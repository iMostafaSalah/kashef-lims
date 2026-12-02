// ── منطق التسجيل الجماعي ────────────────────────────────────────────────
// الحقول، التحقق من الصحة، كشف التكرار، الاستيراد من Excel/الحافظة،
// والحفظ الآمن لدفعة كاملة (رقم تقرير مستقل لكل قضية، بلا تكرار).
import { db } from './lib/db'
import { docs } from './lib/docs'
import { takeReportNumber, newInternalId } from './data'

const SIMPLE_OPTS = { visibleTo: 'group' }

export const CATEGORIES = [
  { key: 'civilian', label: 'مدني', tone: 'bg-sky-50 text-sky-700 border-sky-200' },
  { key: 'prosecution', label: 'نيابة', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  { key: 'emergency', label: 'طوارئ', tone: 'bg-rose-50 text-rose-700 border-rose-200' },
]
export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]))
export const CATEGORY_TONE = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.tone]))

// الحقول المتاحة في الدفعة — categories: الفئات التي يظهر فيها الحقل
export const FIELD_DEFS = [
  { key: 'patientName', label: 'الاسم الكامل', type: 'text', width: 180, aliases: ['الاسم', 'اسم المفحوص', 'الاسم الكامل', 'اسم', 'patient', 'patientname', 'name', 'fullname'] },
  { key: 'patientAge', label: 'العمر', type: 'number', width: 74, aliases: ['العمر', 'السن', 'age', 'years'] },
  { key: 'gender', label: 'الجنس', type: 'select', width: 96, aliases: ['الجنس', 'النوع', 'gender', 'sex'] },
  { key: 'nationalId', label: 'الرقم القومي', type: 'text', width: 150, ltr: true, aliases: ['الرقم القومي', 'الرقم القومى', 'الهوية', 'nationalid', 'national', 'id', 'ssn'] },
  { key: 'authority', label: 'الجهة المحيلة', type: 'select', width: 104, aliases: ['الجهة', 'الجهة المحيلة', 'الجهه', 'authority', 'referrer'] },
  { key: 'caseNo', label: 'رقم القضية / التحقيق', type: 'text', width: 148, aliases: ['رقم القضية', 'القضية', 'رقم التحقيق', 'caseno', 'case', 'investigation'] },
  { key: 'refNo', label: 'رقم الإحالة الرسمي', type: 'text', width: 140, only: ['prosecution'], aliases: ['رقم الاحالة', 'رقم الإحالة', 'الاحالة', 'refno', 'referral', 'referralno'] },
  { key: 'refDate', label: 'تاريخ الإحالة', type: 'date', width: 132, only: ['prosecution'], aliases: ['تاريخ الاحالة', 'تاريخ الإحالة', 'refdate', 'referraldate'] },
  { key: 'org', label: 'الجهة / الإدارة', type: 'text', width: 140, only: ['prosecution'], aliases: ['الجهة الادارية', 'الادارة', 'المنظمة', 'org', 'organization', 'department'] },
  { key: 'sampleType', label: 'نوع العينة', type: 'select', width: 128, aliases: ['نوع العينة', 'العينة', 'sample', 'sampletype'] },
  { key: 'regDate', label: 'تاريخ التسجيل', type: 'date', width: 132, aliases: ['تاريخ التسجيل', 'التاريخ', 'regdate', 'date'] },
  { key: 'notes', label: 'ملاحظات', type: 'text', width: 160, aliases: ['ملاحظات', 'ملاحظة', 'notes', 'remarks'] },
]
export const FIELD_MAP = Object.fromEntries(FIELD_DEFS.map((f) => [f.key, f]))

// الحقول التي تُورَّث من إعدادات الدفعة
export const DEFAULT_FIELDS = ['authority', 'org', 'sampleType', 'regDate']
export const DEFAULT_LABEL = {
  authority: 'الجهة المحيلة',
  org: 'الجهة / الإدارة',
  sampleType: 'نوع العينة',
  regDate: 'تاريخ التسجيل',
}

export const DEFAULT_TEMPLATES = {
  civilian: { required: ['patientName', 'sampleType', 'regDate'] },
  prosecution: { required: ['patientName', 'caseNo', 'refNo', 'authority', 'sampleType', 'regDate'] },
  emergency: { required: ['patientName', 'sampleType', 'regDate'] },
}

// قوالب التسجيل لكل فئة (الحقول الإلزامية) — يحرّرها مدير النظام
export async function loadTemplates() {
  try {
    const row = await db.getShared('labConfig', 'intake')
    return { ...DEFAULT_TEMPLATES, ...(row?.templates || {}) }
  } catch {
    return { ...DEFAULT_TEMPLATES }
  }
}

export async function saveTemplates(groupId, templates) {
  return db.upsertShared('labConfig', { templates }, 'intake', { groupId, visibleTo: 'group' })
}

export function fieldsForCategory(category) {
  return FIELD_DEFS.filter((f) => !f.only || f.only.includes(category))
}

export function requiredForCategory(category, templates) {
  const t = templates?.[category]?.required
  return Array.isArray(t) ? t.filter((k) => fieldsForCategory(category).some((f) => f.key === k)) : DEFAULT_TEMPLATES[category]?.required || ['patientName']
}

export function makeBatchNo() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `BT-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${rand}`
}

export function newRowId() {
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

export function emptyRow(defaults = {}) {
  return {
    rowId: newRowId(),
    patientName: '',
    patientAge: '',
    gender: '',
    nationalId: '',
    authority: defaults.authority || '',
    caseNo: '',
    refNo: '',
    refDate: '',
    org: defaults.org || '',
    sampleType: defaults.sampleType || '',
    regDate: defaults.regDate || '',
    notes: '',
    over: {},
    dupOk: false,
  }
}

export function isBlankRow(row) {
  return !['patientName', 'patientAge', 'nationalId', 'caseNo', 'refNo', 'notes'].some((k) => String(row[k] || '').trim())
}

// ── تطبيع القيم المستوردة ───────────────────────────────────────────────
export function normalizeDate(value) {
  const v = String(value ?? '').trim()
  if (!v) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10)
  // تاريخ رقمي من إكسل (رقم اليوم)
  if (/^\d{5}$/.test(v)) {
    const n = Number(v)
    if (n > 20000 && n < 60000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000)
      return dt.toISOString().slice(0, 10)
    }
  }
  const m = v.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/)
  if (m) {
    let [, a, b, y] = m
    if (y.length === 2) y = `20${y}`
    const day = Number(a) > 12 ? a : b
    const month = Number(a) > 12 ? b : a
    const iso = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    if (isDate(iso)) return iso
  }
  return v
}

export function isDate(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime())
}

export function normalizeGender(value) {
  const v = String(value ?? '').trim().toLowerCase()
  if (!v) return ''
  if (['male', 'm', 'ذكر', 'رجل', 'بنين'].includes(v)) return 'male'
  if (['female', 'f', 'أنثى', 'انثى', 'أنثي', 'امرأة', 'نساء'].includes(v)) return 'female'
  return String(value).trim()
}

export function genderLabel(v) {
  if (v === 'male') return 'ذكر'
  if (v === 'female') return 'أنثى'
  return ''
}

// ── التحقق من صحة الصف ──────────────────────────────────────────────────
export function rowIssues(row, { required, sampleTypes = [], authorities = [] } = {}) {
  const missing = []
  const invalid = []
  for (const key of required || []) {
    if (!String(row[key] ?? '').trim()) missing.push(FIELD_MAP[key]?.label || key)
  }
  const age = String(row.patientAge ?? '').trim()
  if (age && (!/^\d{1,3}$/.test(age) || Number(age) > 130)) invalid.push('العمر يجب أن يكون رقماً بين 0 و130')
  if (row.gender && !['male', 'female'].includes(row.gender)) invalid.push('قيمة الجنس غير معروفة')
  if (row.regDate && !isDate(row.regDate)) invalid.push('تاريخ التسجيل غير صالح')
  if (row.refDate && !isDate(row.refDate)) invalid.push('تاريخ الإحالة غير صالح')
  const ni = String(row.nationalId ?? '').trim()
  if (ni && !/^\d{6,20}$/.test(ni)) invalid.push('الرقم القومي يجب أن يكون أرقاماً فقط')
  if (row.sampleType && sampleTypes.length && !sampleTypes.includes(row.sampleType)) {
    // أنواع العينات الحرة مسموحة، لكن ننبّه فقط إذا كانت القائمة محددة
  }
  if (row.authority && authorities.length && !authorities.includes(row.authority)) {
    // الجهات المضافة يدوياً مسموحة كذلك
  }
  return { missing, invalid, ok: !missing.length && !invalid.length }
}

// ── فهرس القضايا الموجودة لكشف التكرار ─────────────────────────────────
const norm = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

function push(map, key, value) {
  if (!key) return
  const arr = map.get(key)
  if (arr) arr.push(value)
  else map.set(key, [value])
}

export function buildCaseIndex(cases) {
  const byNationalId = new Map()
  const byCaseNo = new Map()
  const byNameDate = new Map()
  for (const c of cases || []) {
    if (c.nationalId) push(byNationalId, String(c.nationalId).trim(), c)
    if (c.caseNo) push(byCaseNo, norm(c.caseNo), c)
    if (c.patientName) push(byNameDate, `${norm(c.patientName)}|${c.regDate || ''}`, c)
  }
  return { byNationalId, byCaseNo, byNameDate }
}

export function findDuplicates(row, index, siblings) {
  const hits = []
  const seen = new Set()
  const add = (reason, payload) => {
    const key = `${reason}:${payload.caseRow?.id || payload.rowId}`
    if (seen.has(key)) return
    seen.add(key)
    hits.push({ reason, ...payload })
  }
  const ni = String(row.nationalId || '').trim()
  if (ni && index?.byNationalId?.get(ni)) {
    for (const c of index.byNationalId.get(ni)) add('الرقم القومي', { caseRow: c })
  }
  const cn = norm(row.caseNo)
  if (cn && index?.byCaseNo?.get(cn)) {
    for (const c of index.byCaseNo.get(cn)) add('رقم القضية', { caseRow: c })
  }
  const nameKey = `${norm(row.patientName)}|${row.regDate || ''}`
  if (row.patientName && row.regDate && index?.byNameDate?.get(nameKey)) {
    for (const c of index.byNameDate.get(nameKey)) add('الاسم وتاريخ التسجيل', { caseRow: c })
  }
  // تطابق داخل نفس الدفعة (لا يشمل الصف نفسه)
  for (const s of siblings || []) {
    if (s.rowId === row.rowId) continue
    if (ni && String(s.nationalId || '').trim() === ni) add('مكرر داخل الدفعة', { rowId: s.rowId, name: s.patientName })
    else if (cn && norm(s.caseNo) === cn) add('رقم قضية مكرر داخل الدفعة', { rowId: s.rowId, name: s.patientName })
  }
  return hits
}

// ── لصق من الحافظة / قراءة ملف ─────────────────────────────────────────
function splitCsvLine(line, delim) {
  if (delim === '\t' || delim === '|') return line.split(delim).map((c) => c.trim())
  const out = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++ }
        else quoted = false
      } else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { out.push(cur.trim()); cur = '' }
    else cur += ch
  }
  out.push(cur.trim())
  return out
}

// يحوّل نصاً ملصوقاً من جدول إلى { columns, rows } — يكتشف الفاصل والترويسة
export function parsePastedText(text) {
  const raw = String(text || '').replace(/\r\n?/g, '\n').trim()
  if (!raw) return { columns: [], rows: [] }
  const lines = raw.split('\n').filter((l) => l.trim().length)
  const first = lines[0]
  const delim = first.includes('\t') ? '\t' : first.includes('|') ? '|' : ','
  const grid = lines.map((l) => splitCsvLine(l, delim))
  const headerRow = grid[0].map((c) => String(c).trim())
  const score = headerRow.filter((h) => guessFieldForHeader(h)).length
  const hasHeader = score >= Math.min(2, headerRow.length)
  const body = hasHeader ? grid.slice(1) : grid
  const width = body.reduce((m, r) => Math.max(m, r.length), 0)
  const columns = hasHeader
    ? headerRow
    : Array.from({ length: width }, (_, i) => `العمود ${i + 1}`)
  const rows = body.map((cells) => {
    const obj = {}
    columns.forEach((c, i) => { obj[c] = cells[i] !== undefined ? String(cells[i]).trim() : '' })
    return obj
  })
  return { columns, rows, hasHeader }
}

export function guessFieldForHeader(header) {
  const h = norm(header).replace(/[ـ*]/g, '')
  if (!h) return null
  for (const f of FIELD_DEFS) {
    if (f.aliases.some((a) => norm(a) === h)) return f.key
  }
  for (const f of FIELD_DEFS) {
    if (f.aliases.some((a) => norm(a).length > 2 && h.includes(norm(a)))) return f.key
  }
  return null
}

export function autoMap(columns) {
  const map = {}
  const used = new Set()
  for (const col of columns || []) {
    const key = guessFieldForHeader(col)
    if (key && !used.has(key)) { map[key] = col; used.add(key) }
  }
  return map
}

// يحوّل الصفوف المستوردة إلى صفوف مسودة، مع تطبيع القيم وتحديد القيم الصريحة
export function rowsFromMapped(records, mapping, defaults, category) {
  const allowed = new Set(fieldsForCategory(category).map((f) => f.key))
  return (records || []).map((rec) => {
    const row = emptyRow(defaults)
    const over = {}
    for (const [field, col] of Object.entries(mapping || {})) {
      if (!col || !allowed.has(field)) continue
      let v = rec[col]
      v = v === undefined || v === null ? '' : String(v).trim()
      if (!v) continue
      if (field === 'gender') v = normalizeGender(v)
      if (field === 'regDate' || field === 'refDate') v = normalizeDate(v)
      if (field === 'patientAge') v = v.replace(/[^\d]/g, '')
      if (field === 'nationalId') v = v.replace(/\s/g, '')
      row[field] = v
      over[field] = true
    }
    row.over = over
    return row
  })
}

// ── ملف قالب الاستيراد (Excel) ──────────────────────────────────────────
export async function buildTemplateFile(category) {
  const fields = fieldsForCategory(category)
  const columns = fields.map((f) => ({ header: f.label, key: f.key, width: Math.max(12, Math.round((f.width || 120) / 7)) }))
  const example = {}
  for (const f of fields) {
    if (f.key === 'patientName') example[f.key] = 'اسم تجريبي (غير حقيقي)'
    else if (f.key === 'patientAge') example[f.key] = '35'
    else if (f.key === 'gender') example[f.key] = 'ذكر'
    else if (f.key === 'nationalId') example[f.key] = '29001011234567'
    else if (f.key === 'sampleType') example[f.key] = 'بول'
    else if (f.key === 'regDate' || f.key === 'refDate') example[f.key] = new Date().toISOString().slice(0, 10)
    else if (f.key === 'authority') example[f.key] = category === 'prosecution' ? 'نيابة' : category === 'emergency' ? 'طوارئ' : 'مدني'
    else if (f.key === 'caseNo') example[f.key] = 'جنح 2026/1187'
    else if (f.key === 'refNo') example[f.key] = 'إحالة 2026/55'
    else example[f.key] = ''
  }
  return docs.xlsx(
    { sheets: [{ name: 'الحالات', columns, rows: [example] }] },
    { filename: `قالب-تسجيل-${CATEGORY_LABEL[category] || 'حالات'}.xlsx` },
  )
}

// ── حفظ الدفعة كقضايا مستقلة ────────────────────────────────────────────
export async function commitBatchRows({ batch, rows, groupId, numbering, personName, substances, panelCodes, testCodes, onProgress }) {
  // أمان ضد الإرسال المكرر / إعادة التحميل: القضايا المسجّلة سابقاً تُقرأ من قاعدة البيانات
  const already = await db.selectAllShared('labCases', { batchId: batch.id }).catch(() => [])
  const done = new Set((already || []).map((c) => c.batchRowId).filter(Boolean))
  const subMap = new Map((substances || []).map((s) => [s.code, s]))
  const panel = (panelCodes || []).map((c) => subMap.get(c)).filter(Boolean)
  const created = []
  const errors = []
  let idx = 0
  for (const r of rows) {
    idx += 1
    if (done.has(r.rowId)) continue
    try {
      const num = await takeReportNumber(groupId, numbering)
      const caseRow = await db.insertShared(
        'labCases',
        {
          patientName: String(r.patientName || '').trim(),
          patientAge: String(r.patientAge || '').trim(),
          gender: r.gender || '',
          nationalId: String(r.nationalId || '').trim(),
          regDate: r.regDate || '',
          authority: r.authority || '',
          caseNo: String(r.caseNo || '').trim(),
          refNo: String(r.refNo || '').trim(),
          refDate: r.refDate || '',
          org: String(r.org || '').trim(),
          notes: String(r.notes || '').trim(),
          samples: r.sampleType ? [r.sampleType] : [],
          testIds: testCodes || [],
          batchId: batch.id,
          batchNo: batch.batchNo,
          batchRowId: r.rowId,
          internalId: newInternalId(),
          serial: num.seq,
          serialPeriod: num.period,
          reportNo: num.reportNo,
          status: 'draft',
          submittedByName: personName || '',
          submittedAt: new Date().toISOString(),
        },
        undefined,
        { groupId, ...SIMPLE_OPTS },
      )
      if (panel.length) {
        const resultRows = panel.map((sub) => ({
          caseId: caseRow.id,
          substanceCode: sub.code,
          nameAr: sub.nameAr,
          nameEn: sub.nameEn,
          group: sub.group,
          testCodes: sub.tests || [],
          method: (sub.tests || []).find((t) => (testCodes || []).includes(t)) || sub.tests?.[0] || '',
          result: null,
          remark: '',
        }))
        try {
          await db.insertManyShared('labResults', resultRows, { groupId, ...SIMPLE_OPTS })
        } catch (resErr) {
          errors.push({
            rowId: r.rowId,
            name: r.patientName,
            message: `سُجّلت القضية ${num.reportNo} لكن تعذّر إنشاء صفوف النتائج: ${resErr?.say || resErr?.message || ''}`,
            caseId: caseRow.id,
            soft: true,
          })
        }
      }
      created.push(caseRow)
    } catch (e) {
      errors.push({ rowId: r.rowId, name: r.patientName, message: e?.say || e?.message || 'تعذّر حفظ الصف' })
    }
    onProgress?.({ done: idx, total: rows.length, created: created.length, errors: errors.length })
  }
  return { created, errors, skipped: done.size }
}

// نسبة تقدّم حالة القضية داخل الدفعة
export function caseStage(c) {
  if (c.status === 'approved') return { key: 'final', label: 'تقرير نهائي' }
  if (c.status === 'reviewed') return { key: 'reviewed', label: 'تمت المراجعة' }
  if (c.status === 'results_entered') return { key: 'entered', label: 'نتائج مُدخلة' }
  return { key: 'waiting', label: 'بانتظار التحليل' }
}
