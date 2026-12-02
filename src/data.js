// طبقة الوصول للبيانات — كل الكتابات تمر من هنا
import { db } from './lib/db'
import { team } from './lib/team'
import {
  SUBSTANCES,
  DEFAULT_LAB,
  DEFAULT_NUMBERING,
  DEFAULT_AUTHORITIES,
  DEFAULT_SAMPLES,
  COMMENT_RULES,
  DEFAULT_PROFILES,
  authorityProfileKey,
} from './constants'

const ON = { visibleTo: 'group' }

let _groupId = null
export async function getGroupId() {
  if (_groupId) return _groupId
  const id = await team.groupId()
  _groupId = id
  return id
}
export function resetGroupCache() { _groupId = null }

function opts(groupId, extra) {
  return { groupId, ...ON, ...(extra || {}) }
}

// ── التهيئة الأولى (idempotent) ───────────────────────────────────────
// تهيئة واحدة مشتركة لكل جلسة: عدة شاشات تفتح معاً لا تُطلق عمليتي إدخال متزامنتين
let _seedPromise = null
export function ensureSeed(groupId) {
  if (!_seedPromise) {
    _seedPromise = seedAll(groupId).catch((e) => {
      _seedPromise = null // فشل التهيئة لا يُثبَّت — يُعاد المحاولة عند الطلب التالي
      throw e
    })
  }
  return _seedPromise
}

async function seedAll(groupId) {
  const subs = await db.selectShared('substances', {}, { limit: 1 })
  if (!subs.length) {
    const rows = SUBSTANCES.map((s) => ({ ...s }))
    try {
      await db.insertManyShared('substances', rows, { idField: 'code', ...opts(groupId) })
    } catch (e) {
      // إن كان السجل موجوداً بالفعل (سباق بين جهازين) لا نُظهر خطأ
      const again = await db.selectShared('substances', {}, { limit: 1 })
      if (!again.length) throw e
    }
  }
  // مادة أُضيفت بعد التهيئة الأولى (K2) — تُضاف مرة واحدة فقط إن لم تكن موجودة
  const k2 = SUBSTANCES.find((s) => s.code === 'k2')
  if (k2) {
    const haveK2 = await db.getShared('substances', 'k2').catch(() => null)
    if (!haveK2) {
      try {
        await db.upsertShared('substances', { ...k2 }, 'k2', opts(groupId))
      } catch {
        /* موجودة بالفعل أو لا توجد صلاحية — لا تعطّل التحميل */
      }
    }
  }
  const defaults = [
    { id: 'lab', data: { ...DEFAULT_LAB } },
    { id: 'numbering', data: { ...DEFAULT_NUMBERING } },
    { id: 'options', data: { authorities: DEFAULT_AUTHORITIES, sampleTypes: DEFAULT_SAMPLES } },
  ]
  for (const d of defaults) {
    const row = await db.getShared('labConfig', d.id)
    if (!row) {
      try {
        await db.insertShared('labConfig', d.data, d.id, opts(groupId))
      } catch {
        /* موجود بالفعل */
      }
    }
  }
}

export async function loadConfig() {
  const rows = await db.selectShared('labConfig', { id: { in: ['lab', 'numbering', 'options'] } })
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]))
  return {
    lab: { ...DEFAULT_LAB, ...(byId.lab || {}) },
    numbering: { ...DEFAULT_NUMBERING, ...(byId.numbering || {}) },
    options: {
      authorities: byId.options?.authorities?.length ? byId.options.authorities : DEFAULT_AUTHORITIES,
      sampleTypes: byId.options?.sampleTypes?.length ? byId.options.sampleTypes : DEFAULT_SAMPLES,
    },
  }
}

export async function saveConfigRow(groupId, id, patch) {
  return db.upsertShared('labConfig', patch, id, opts(groupId, { writableBy: 'members' }))
}

// ── ملفات الفحص الافتراضية (مدني / نيابة / طوارئ) ─────────────────────
export async function loadProfiles() {
  const row = await db.getShared('labConfig', 'profiles').catch(() => null)
  const stored = row?.profiles || {}
  const profiles = {}
  for (const key of Object.keys(DEFAULT_PROFILES)) {
    profiles[key] = Array.isArray(stored[key]) ? stored[key] : [...DEFAULT_PROFILES[key]]
  }
  return { profiles, updatedAt: row?.updatedAt || null }
}

export async function saveProfiles(groupId, profiles) {
  const clean = {}
  for (const key of Object.keys(profiles || {})) {
    clean[key] = (profiles[key] || []).filter(Boolean)
  }
  return saveConfigRow(groupId, 'profiles', { profiles: clean })
}

// مواد الملف بالترتيب المعتمد، مع تجاهل أي كود غير موجود في القائمة المرجعية
export function profileSubstances(profiles, catalog, authority) {
  const codes = profiles?.[authorityProfileKey(authority)] || []
  const byCode = new Map((catalog || []).map((s) => [s.code, s]))
  return codes.map((c) => byCode.get(c)).filter(Boolean)
}

// ── ترقيم التقارير ─────────────────────────────────────────────────────
export function formatSerial(seq, cfg) {
  const len = Math.max(1, Number(cfg?.length) || 6)
  return String(seq).padStart(len, '0')
}

export function serialPeriod(cfg) {
  if (cfg?.monthly === false) return 'ALL'
  return new Date().toISOString().slice(0, 7)
}

// يستهلك رقماً جديداً بأمان (عدّاد ذرّي على الخادم) — لا تكرار ولا إعادة استخدام
export async function takeReportNumber(groupId, cfg) {
  const period = serialPeriod(cfg)
  const id = `counter-${period}`
  let row = await db.getShared('labCounters', id)
  if (!row) {
    try {
      row = await db.insertShared(
        'labCounters',
        { period, last: Math.max(0, Number(cfg?.start || 1) - 1) },
        id,
        opts(groupId),
      )
    } catch (e) {
      row = await db.getShared('labCounters', id)
      if (!row) throw e
    }
  }
  const updated = await db.incrementShared('labCounters', id, 'last', 1)
  const seq = Number(updated?.last ?? 0)
  const end = Number(cfg?.end || 0)
  if (end && seq > end) {
    await db.incrementShared('labCounters', id, 'last', -1).catch(() => {})
    const err = new Error('تم بلوغ الحد الأقصى لتسلسل أرقام التقارير لهذه الفترة. حدّث إعدادات الترقيم.')
    err.code = 'SERIAL_EXHAUSTED'
    throw err
  }
  return { seq, serial: formatSerial(seq, cfg), period, reportNo: `${cfg?.prefix || 'No.'} ${formatSerial(seq, cfg)}` }
}

// ── القضايا ────────────────────────────────────────────────────────────
export function newInternalId() {
  const rnd = Math.random().toString(36).slice(2, 7).toUpperCase()
  return `ATH-${Date.now().toString(36).toUpperCase()}-${rnd}`
}

export async function createCase(groupId, fields, numbering) {
  const num = await takeReportNumber(groupId, numbering)
  const row = await db.insertShared(
    'labCases',
    {
      ...fields,
      internalId: newInternalId(),
      serial: num.seq,
      serialPeriod: num.period,
      reportNo: num.reportNo,
      status: 'draft',
      samples: fields.samples || [],
      testIds: fields.testIds || [],
    },
    undefined,
    opts(groupId),
  )
  return { row, num }
}

export async function getCase(id) {
  return db.getShared('labCases', id)
}

export async function updateCase(id, patch) {
  return db.updateShared('labCases', id, patch)
}

export async function deleteCase(id) {
  return db.deleteShared('labCases', id)
}

export async function listResults(caseId) {
  return db.selectShared('labResults', { caseId }, { order: 'nameEn' })
}

// يضيف صفوف نتيجة للمواد المختارة (لا يكرر مادة موجودة)
export async function addResultRows(groupId, caseId, substances) {
  const existing = await db.selectShared('labResults', { caseId })
  const have = new Set(existing.map((r) => r.substanceCode))
  const fresh = substances
    .filter((s) => !have.has(s.code))
    .map((s) => ({
      caseId,
      substanceCode: s.code,
      nameEn: s.nameEn,
      nameAr: s.nameAr,
      group: s.group,
      testCodes: s.tests,
      result: null,
      method: s.tests?.[0] || '',
    }))
  if (fresh.length) await db.insertManyShared('labResults', fresh, opts(groupId))
  return fresh.length
}

export async function setResultValue(id, patch) {
  return db.updateShared('labResults', id, patch)
}

export async function removeResultRow(id) {
  return db.deleteShared('labResults', id)
}

// ── التعليقات المخبرية ─────────────────────────────────────────────────
export async function listComments(caseId) {
  return db.selectShared('labComments', { caseId }, { order: 'createdAt' })
}

export async function addComment(groupId, caseId, text, ruleId) {
  return db.insertShared('labComments', { caseId, text, ruleId: ruleId || null, approved: false }, undefined, opts(groupId))
}

export async function updateComment(id, patch) {
  return db.updateShared('labComments', id, patch)
}

export async function deleteComment(id) {
  return db.deleteShared('labComments', id)
}

// ── محرك اقتراح التعليقات (نصوص للمراجعة فقط) ─────────────────────────
export function suggestComments(results) {
  const done = results.filter((r) => r.result && r.result !== 'not_performed')
  if (!done.length) return []
  const positives = done.filter((r) => r.result === 'positive')
  const out = []
  for (const rule of COMMENT_RULES) {
    const m = rule.match
    let hit = false
    if (m.positive) {
      hit = positives.some((r) => (m.group ? r.group === m.group : m.codes?.includes(r.substanceCode)))
    } else if (m.anyInconclusive) {
      hit = done.some((r) => r.result === 'inconclusive' || r.result === 'invalid')
    } else if (m.allNegative) {
      hit = positives.length === 0 && done.every((r) => r.result === 'negative')
    }
    if (hit) out.push({ id: rule.id, text: rule.text })
  }
  return out
}

export function maskNationalId(value, reveal) {
  const v = String(value || '').trim()
  if (!v) return '—'
  if (reveal) return v
  if (v.length <= 4) return '*'.repeat(v.length)
  return `${'*'.repeat(Math.max(4, v.length - 4))}${v.slice(-4)}`
}

export function summarizeResults(results) {
  const list = results || []
  const counted = list.filter((r) => r.result && r.result !== 'not_performed')
  const by = (v) => counted.filter((r) => r.result === v)
  const positives = by('positive')
  return {
    total: list.length,
    recorded: list.filter((r) => !!r.result).length,
    performed: counted.length,
    positive: positives.length,
    negative: by('negative').length,
    inconclusive: by('inconclusive').length,
    invalid: by('invalid').length,
    // نتائج لم تُسجَّل بعد — ليست إيجابية ولا سلبية
    pending: list.filter((r) => !r.result).length,
    notPerformed: list.filter((r) => r.result === 'not_performed').length,
    positiveNames: positives.map((r) => r.nameAr || r.nameEn),
    positiveList: positives,
  }
}

// ── بيانات تجريبية (لا تحتوي أي بيانات حقيقية) ────────────────────────
export async function seedDemoCases(groupId, personName, numbering) {
  const today = new Date()
  const day = (offset) => {
    const d = new Date(today)
    d.setDate(d.getDate() - offset)
    return d.toISOString().slice(0, 10)
  }
  const demo = [
    {
      patientName: 'أحمد محمد السيد (تجريبي)',
      patientAge: '29',
      gender: 'male',
      nationalId: '29001011234567',
      regDate: day(1),
      authority: 'نيابة',
      caseNo: 'جنح 2026/1187',
      notes: 'عينة واردة من النيابة العامة — بيانات تجريبية للعرض',
      samples: ['بول'],
      picks: [
        { code: 'amphetamine', result: 'positive', method: 'tlc' },
        { code: 'cannabinoids', result: 'positive', method: 'immuno' },
        { code: 'morphine', result: 'negative', method: 'tlc' },
        { code: 'cocaine', result: 'negative', method: 'tlc' },
        { code: 'benzodiazepines', result: 'negative', method: 'tlc' },
      ],
    },
    {
      patientName: 'منى عبد الرحمن (تجريبي)',
      patientAge: '34',
      gender: 'female',
      nationalId: '34001029876543',
      regDate: day(4),
      authority: 'طوارئ',
      caseNo: 'طوارئ 2026/441',
      notes: 'حالة تسمم مشتبه — بيانات تجريبية',
      samples: ['بول ودم', 'قيء'],
      picks: [
        { code: 'organophosphates', result: 'positive', method: 'tlc' },
        { code: 'benzodiazepines', result: 'inconclusive', method: 'tlc' },
        { code: 'ethanol', result: 'negative', method: 'hsgc' },
        { code: 'paracetamol', result: 'positive', method: 'color' },
      ],
    },
    {
      patientName: 'سامي فتحي (تجريبي)',
      patientAge: '41',
      gender: 'male',
      nationalId: '41001035555111',
      regDate: day(9),
      authority: 'مدني',
      caseNo: 'إداري 2026/77',
      notes: 'طلب فحص روتيني — بيانات تجريبية',
      samples: ['دم'],
      picks: [
        { code: 'ethanol', result: 'negative', method: 'hsgc' },
        { code: 'lead', result: 'negative', method: 'aas' },
        { code: 'salicylates', result: 'negative', method: 'color' },
      ],
    },
  ]
  const created = []
  for (const d of demo) {
    const { picks, ...fields } = d
    const num = await takeReportNumber(groupId, numbering)
    const row = await db.insertShared(
      'labCases',
      {
        ...fields,
        internalId: newInternalId(),
        serial: num.seq,
        serialPeriod: num.period,
        reportNo: num.reportNo,
        status: 'results_entered',
        testIds: [...new Set(picks.map((p) => p.method))],
        submittedByName: personName,
        demo: true,
      },
      undefined,
      opts(groupId),
    )
    const subMap = Object.fromEntries(SUBSTANCES.map((s) => [s.code, s]))
    const rows = picks.map((p) => {
      const s = subMap[p.code]
      return {
        caseId: row.id,
        substanceCode: s.code,
        nameEn: s.nameEn,
        nameAr: s.nameAr,
        group: s.group,
        testCodes: s.tests,
        method: p.method,
        result: p.result,
        remark: '',
      }
    })
    await db.insertManyShared('labResults', rows, opts(groupId))
    created.push(row)
  }
  // اعتماد القضية الأولى كمثال على المسار الكامل
  const first = created[0]
  try {
    if (first) {
      const res = await db.selectShared('labResults', { caseId: first.id })
      await db.batch(
        res.map((r) => ({ action: 'updateShared', collection: 'labResults', id: r.id, data: { frozen: true } })),
      )
      await db.updateShared('labCases', first.id, { status: 'approved', summary: summarizeResults(res) })
      await db.insertShared(
        'labComments',
        {
          caseId: first.id,
          ruleId: 'stimulants',
          approved: true,
          text: 'أظهر الفحص وجود إحدى مواد المنشطات في العينة المفحوصة. يُرجى مطابقة النتيجة مع البيانات الإكلينيكية وتقرير الاستلام.',
        },
        undefined,
        opts(groupId),
      )
    }
  } catch {
    /* الحالات أُنشئت بالفعل — الاعتماد يحتاج دور كيميائي/مدير */
  }
  return created.length
}

// لقطة التقرير — تُحفظ عند الاعتماد النهائي ولا تُعدّل بعده
export async function saveReportSnapshot(groupId, caseRow, results, comments, lab) {
  return db.insertShared(
    'labReports',
    {
      caseId: caseRow.id,
      internalId: caseRow.internalId,
      reportNo: caseRow.reportNo,
      patientName: caseRow.patientName,
      snapshot: {
        case: caseRow,
        results: results.map((r) => ({
          nameEn: r.nameEn,
          nameAr: r.nameAr,
          group: r.group,
          method: r.method,
          result: r.result,
          remark: r.remark || '',
        })),
        comments: comments.filter((c) => c.approved).map((c) => ({ text: c.text })),
        lab,
      },
      generatedAt: new Date().toISOString(),
    },
    undefined,
    opts(groupId),
  )
}
