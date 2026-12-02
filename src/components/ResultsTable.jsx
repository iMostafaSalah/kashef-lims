import React, { useEffect, useMemo, useRef, useState } from 'react'
import { RotateCcw, History, Lock, AlertTriangle, FlaskConical, MoreVertical } from 'lucide-react'
import { db } from '../lib/db'
import { TEST_MAP, RESULT_OPTIONS, PENDING_LABEL } from '../constants'
import { toast } from './ui'
import ResultToggle, { CycleLegend, toggleLabel } from './ResultToggle'
import { nextResult, saveResult, undoResult, loadResultAudit, refreshCaseResultsStatus } from '../results'

const timeOf = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

// جدول إدخال النتائج — نقر واحد لكل خلية + تنقل بلوحة المفاتيح + تراجع فوري
export default function ResultsTable({ results = [], editable, groupId, personName, caseId, onChanged }) {
  const [overrides, setOverrides] = useState({})
  const [busyCell, setBusyCell] = useState(null)
  const [change, setChange] = useState(null)
  const [trail, setTrail] = useState([])
  const [menuFor, setMenuFor] = useState(null)
  const cellRefs = useRef([])

  const valueOf = (r) => (Object.prototype.hasOwnProperty.call(overrides, r.id) ? overrides[r.id] : r.result || null)

  useEffect(() => {
    let alive = true
    loadResultAudit(caseId, 8).then((rows) => {
      if (alive) setTrail(rows)
    })
    return () => {
      alive = false
    }
  }, [caseId])

  // إغلاق قائمة الحالات الإضافية عند النقر خارجها
  useEffect(() => {
    if (!menuFor) return
    const close = () => setMenuFor(null)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [menuFor])

  const pendingCount = useMemo(() => results.filter((r) => !valueOf(r)).length, [results, overrides])

  function focusCell(idx) {
    const list = cellRefs.current.filter(Boolean)
    if (!list.length) return
    const clamped = Math.max(0, Math.min(list.length - 1, idx))
    list[clamped]?.focus()
  }

  function onKeyDown(e, idx) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault()
      focusCell(idx + 1)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      focusCell(idx - 1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      focusCell(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      focusCell(results.length - 1)
    }
  }

  // الحالات المتقدمة (غير حاسم / غير صالح / لم يُجرَ) تُسجَّل من نفس مسار الحفظ والسجل
  const EXTRA_OPTIONS = RESULT_OPTIONS.filter((o) =>
    ['inconclusive', 'invalid', 'not_performed'].includes(o.value),
  )

  async function applyDirect(row, to) {
    setMenuFor(null)
    await saveValue(row, to)
  }

  async function toggle(row, idx) {
    cellRefs.current[idx]?.focus()
    await saveValue(row, nextResult(valueOf(row)))
  }

  async function saveValue(row, to) {
    if (!editable) return
    const current = valueOf(row)
    if ((current || null) === (to || null)) return
    setOverrides((o) => ({ ...o, [row.id]: to }))
    setBusyCell(row.id)
    const res = await saveResult({
      groupId,
      row: { ...row, result: current },
      to,
      personName,
      source: 'case',
    })
    setBusyCell(null)
    if (!res.ok) {
      setOverrides((o) => {
        const n = { ...o }
        delete n[row.id]
        return n
      })
      toast(res.reason || 'تعذّر حفظ النتيجة', 'error')
      return
    }
    if (res.changed) {
      setChange({
        caseId: row.caseId,
        resultId: row.id,
        substanceCode: row.substanceCode,
        nameAr: row.nameAr,
        nameEn: row.nameEn,
        from: res.from,
        to: res.to,
        auditId: res.auditId,
        at: res.at,
      })
      if (res.auditFailed) toast('حُفظت النتيجة لكن تعذّر تقييدها في سجل التدقيق', 'error')
      loadResultAudit(caseId, 8).then(setTrail)
      refreshCaseResultsStatus(groupId, row.caseId)
      onChanged?.()
    }
  }

  async function undo() {
    if (!change) return
    const res = await undoResult({ groupId, change, personName, source: 'case' })
    if (!res.ok) {
      toast(res.reason || 'تعذّر التراجع', 'error')
      return
    }
    setOverrides((o) => ({ ...o, [change.resultId]: change.from || null }))
    toast('تم التراجع عن آخر تغيير', 'success')
    loadResultAudit(caseId, 8).then(setTrail)
    refreshCaseResultsStatus(groupId, change.caseId)
    setChange(null)
    onChanged?.()
  }

  async function patchField(row, patch) {
    if (!editable) return
    try {
      await db.updateShared('labResults', row.id, patch)
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ التعديل', 'error')
    }
  }

  return (
    <div>
      <div className="px-4 md:px-5 pt-1 pb-3 flex flex-wrap items-center gap-2 justify-between">
        <CycleLegend />
        <span className="text-[11.5px] text-slate-500">
          {pendingCount > 0 ? `${pendingCount} مادة لم تُسجَّل نتيجتها بعد` : 'كل المواد لها نتيجة مسجّلة'}
        </span>
      </div>

      {change && (
        <div className="mx-4 md:mx-5 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-secondary/30 bg-secondary/[0.06] px-3 py-2 text-[12.5px] text-primary">
          <RotateCcw size={14} className="text-secondary" />
          <span className="flex-1 min-w-0">
            آخر تغيير: <strong>{change.nameAr || change.nameEn}</strong> ←{' '}
            <strong>{toggleLabel(change.to)}</strong> <span className="text-slate-500">({timeOf(change.at)})</span>
          </span>
          <button className="btn-ghost btn-sm" onClick={undo}>تراجع</button>
          <button className="text-slate-400 p-1" onClick={() => setChange(null)} aria-label="إغلاق">×</button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead>
            <tr>
              <th className="th">المادة</th>
              <th className="th w-44">طريقة الفحص</th>
              <th className="th w-40">النتيجة (نقرة واحدة)</th>
              <th className="th">ملاحظة</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, idx) => (
              <tr key={r.id}>
                <td className="td">
                  <div className="font-medium text-slate-800">{r.nameAr}</div>
                  <div className="text-[11.5px] text-slate-400" style={{ direction: 'ltr', textAlign: 'right' }}>{r.nameEn}</div>
                </td>
                <td className="td">
                  <select
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[12.5px] bg-white"
                    value={r.method || ''}
                    disabled={!editable}
                    onChange={(e) => patchField(r, { method: e.target.value })}
                  >
                    <option value="">— اختر —</option>
                    {(r.testCodes || []).map((t) => (
                      <option key={t} value={t}>{TEST_MAP[t]?.nameAr || t}</option>
                    ))}
                  </select>
                </td>
                <td className="td">
                  <div className="flex items-center gap-1">
                    <div className="flex-1 min-w-0">
                      <ResultToggle
                        value={valueOf(r)}
                        onToggle={() => toggle(r, idx)}
                        disabled={!editable}
                        busy={busyCell === r.id}
                        title={r.nameAr}
                        idx={idx}
                        cellRef={(el) => { cellRefs.current[idx] = el }}
                        onKeyDown={(e) => onKeyDown(e, idx)}
                      />
                    </div>
                    {editable && (
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-slate-100"
                          onClick={(e) => { e.stopPropagation(); setMenuFor(menuFor === r.id ? null : r.id) }}
                          aria-label={`حالات أخرى لـ ${r.nameAr}`}
                          title="حالات أخرى: غير حاسم / غير صالح / لم يُجرَ"
                        >
                          <MoreVertical size={15} />
                        </button>
                        {menuFor === r.id && (
                          <div className="absolute z-20 mt-1 end-0 w-44 rounded-xl border border-slate-200 bg-white shadow-lg p-1">
                            {EXTRA_OPTIONS.map((o) => (
                              <button
                                key={o.value}
                                type="button"
                                className={`w-full text-right rounded-lg px-2.5 py-1.5 text-[12.5px] hover:bg-slate-50 ${(valueOf(r) || '') === o.value ? 'text-secondary font-medium' : 'text-slate-600'}`}
                                onClick={() => applyDirect(r, o.value)}
                              >
                                {o.label}
                              </button>
                            ))}
                            <button
                              type="button"
                              className="w-full text-right rounded-lg px-2.5 py-1.5 text-[12.5px] text-slate-500 hover:bg-slate-50 border-t border-slate-100 mt-0.5"
                              onClick={() => applyDirect(r, null)}
                            >
                              {PENDING_LABEL}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </td>
                <td className="td">
                  <input
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[12.5px]"
                    defaultValue={r.remark || ''}
                    disabled={!editable}
                    placeholder="ملاحظة على النتيجة…"
                    onBlur={(e) => {
                      if ((e.target.value || '') !== (r.remark || '')) patchField(r, { remark: e.target.value })
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="px-4 md:px-5 py-3 border-t border-slate-100">
        <div className="flex items-center gap-2 mb-2">
          <History size={14} className="text-secondary" />
          <span className="text-[12.5px] font-medium text-slate-600">سجل تغييرات النتائج</span>
          <span className="text-[11px] text-slate-400">غير قابل للتعديل — يسجّل القيمة السابقة والجديدة والمستخدم والوقت</span>
        </div>
        {trail.length === 0 ? (
          <p className="text-[12px] text-slate-400">لا توجد تغييرات مسجّلة بعد.</p>
        ) : (
          <ol className="space-y-1.5 max-h-56 overflow-y-auto">
            {trail.map((t) => (
              <li key={t.id} className="flex items-start gap-2 text-[12px]">
                <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${t.undo ? 'bg-amber-400' : t.to === 'positive' ? 'bg-rose-500' : t.to === 'negative' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <div className="flex-1 min-w-0">
                  <span className="text-slate-700">{t.nameAr || t.nameEn || t.substanceCode}</span>
                  <span className="text-slate-400"> · {t.from ? toggleLabel(t.from) : toggleLabel(null)} ← {t.to ? toggleLabel(t.to) : toggleLabel(null)}</span>
                  {t.undo && <span className="chip bg-amber-50 text-amber-700 ms-1 text-[10px]">تراجع</span>}
                  <div className="text-[11px] text-slate-400">
                    {t.byName || 'مستخدم'} · {new Date(t.at || t.createdAt).toLocaleString('ar-EG-u-nu-latn')}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {!editable && (
        <div className="px-4 md:px-5 pb-3 flex items-center gap-2 text-[12px] text-slate-500">
          <Lock size={13} /> {results.some((r) => r.frozen) ? 'النتائج مقفلة بعد الاعتماد النهائي' : 'ليست لديك صلاحية إدخال النتائج'}
        </div>
      )}
      {pendingCount > 0 && editable && (
        <div className="px-4 md:px-5 pb-4 flex items-start gap-2 text-[11.5px] text-amber-700">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
          <span>لا يمكن اعتماد التقرير نهائياً قبل تسجيل نتيجة لكل مادة مفحوصة — إلا كتقرير مبدئي موثّق.</span>
        </div>
      )}
      {results.length === 0 && (
        <div className="p-6 text-center text-[13px] text-slate-400">
          <FlaskConical size={18} className="mx-auto mb-2 text-slate-300" /> لم تُختر مواد بعد.
        </div>
      )}
    </div>
  )
}
