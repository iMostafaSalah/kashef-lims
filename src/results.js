// ── محرك إدخال النتائج ──────────────────────────────────────────────────
// نقرة واحدة تُدوّر النتيجة: لم تُسجَّل ← إيجابي ← سلبي ← لم تُسجَّل
// كل تغيير يُحفظ في قاعدة البيانات ويُقيَّد في سجل تدقيق مستقل (append-only)
// يمكن التراجع عن آخر تغيير، ويُقيَّد التراجع نفسه في السجل.
import { db } from './lib/db'

const OPTS = { visibleTo: 'group' }

// دورة الحالات — القيمة الفارغة (null) تعني "لم تُسجَّل بعد"
export const CYCLE = [null, 'positive', 'negative']

export function nextResult(current) {
  const v = current || null
  if (!v) return 'positive'
  if (v === 'positive') return 'negative'
  if (v === 'negative') return null
  // أي حالة أخرى (غير حاسم / غير صالح / لم يُجرَ) تنتقل إلى إيجابي
  return 'positive'
}

export function isPending(row) {
  return !row?.result
}

// قفل لكل صف: يمنع أي كتابة متزامنة لنفس النتيجة (نقر سريع متكرر)
const inflight = new Map()

export function isInflight(id) {
  return inflight.has(id)
}

async function writeAudit(groupId, payload) {
  try {
    return await db.insertShared('resultAudit', payload, undefined, { groupId, ...OPTS })
  } catch (err) {
    console.error('[results] writeAudit failed:', err)
    // فشل تقييد السجل لا يُفقد النتيجة نفسها، لكن يُبلَّغ عنه في نتيجة العملية
    return null
  }
}

/**
 * حفظ نتيجة جديدة لصف واحد.
 * from/to: 'positive' | 'negative' | 'inconclusive' | 'invalid' | 'not_performed' | null
 */
export async function saveResult({ groupId, row, to, personName, source = 'case' }) {
  if (!row?.id) return { ok: false, reason: 'no-row' }
  const from = row.result || null
  if (from === to) return { ok: true, changed: false }

  // انتظار أي كتابة جارية لنفس الصف: النقر السريع المتكرر لا يُنتج كتابتين متزامنتين
  const prior = inflight.get(row.id)
  if (prior) {
    try {
      await prior
    } catch {
      /* الكتابة السابقة فشلت بالفعل — نتابع بالحالية */
    }
  }

  const at = new Date().toISOString()
  const task = db.updateShared('labResults', row.id, {
    result: to,
    resultBy: personName || '',
    resultAt: at,
  })
  inflight.set(row.id, task)
  try {
    await task
    const audit = await writeAudit(groupId, {
      caseId: row.caseId,
      resultId: row.id,
      substanceCode: row.substanceCode || '',
      nameAr: row.nameAr || '',
      nameEn: row.nameEn || '',
      from: from || '',
      to: to || '',
      at,
      byName: personName || '',
      source,
      undo: false,
    })
    return { ok: true, changed: true, from, to, at, auditId: audit?.id || null, auditFailed: !audit }
  } catch (e) {
    return { ok: false, reason: e?.say || e?.message || 'write-failed', error: e }
  } finally {
    if (inflight.get(row.id) === task) inflight.delete(row.id)
  }
}

/** التراجع عن تغيير واحد — يُقيَّد في السجل كتغيير عكسي */
export async function undoResult({ groupId, change, personName, source = 'case' }) {
  if (!change?.resultId) return { ok: false, reason: 'no-change' }
  const at = new Date().toISOString()
  try {
    await db.updateShared('labResults', change.resultId, {
      result: change.from || null,
      resultBy: personName || '',
      resultAt: at,
    })
    const audit = await writeAudit(groupId, {
      caseId: change.caseId,
      resultId: change.resultId,
      substanceCode: change.substanceCode || '',
      nameAr: change.nameAr || '',
      nameEn: change.nameEn || '',
      from: change.to || '',
      to: change.from || '',
      at,
      byName: personName || '',
      source,
      undo: true,
      undoOf: change.auditId || null,
    })
    return { ok: true, at, auditFailed: !audit }
  } catch (e) {
    return { ok: false, reason: e?.say || e?.message || 'write-failed', error: e }
  }
}

/** تحديث حالة نتائج القضية (مسجّلة / جارية / مكتملة) بعد كل تغيير */
export async function refreshCaseResultsStatus(groupId, caseId) {
  if (!caseId) return null
  const rows = await db.selectShared('labResults', { caseId }).catch((err) => {
    console.error('[results] Failed to load labResults for status refresh:', err)
    return []
  })
  const pending = rows.filter((r) => !r.result).length
  const total = rows.length
  const recorded = total - pending
  const resultsStatus = !total ? 'pending' : pending === 0 ? 'complete' : recorded > 0 ? 'in_progress' : 'pending'
  const summary = { total, recorded, pending }
  try {
    await db.updateShared('labCases', caseId, {
      resultsStatus,
      summary,
      resultsUpdatedAt: new Date().toISOString(),
    })
    return { resultsStatus, summary, statusUpdateFailed: false }
  } catch (err) {
    console.warn('[results] refreshCaseResultsStatus update failed:', err)
    // القضية معتمدة/مقفلة أو تعذّر التحديث
    return { resultsStatus, summary, statusUpdateFailed: true }
  }
}

/** آخر تغييرات النتائج لقضية (سجل التدقيق) */
export async function loadResultAudit(caseId, limit = 10) {
  return db
    .selectShared('resultAudit', { caseId }, { order: '-createdAt', limit })
    .catch(() => [])
}

export function resultLabel(value, RESULT_MAP, PENDING_LABEL) {
  if (!value) return PENDING_LABEL
  return RESULT_MAP[value]?.label || value
}
