import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ClipboardCheck, MousePointerClick, RotateCcw, AlertTriangle, RefreshCw,
} from 'lucide-react'
import { db } from '../lib/db'
import { useSession } from '../hooks/useSession'
import { SectionHeader, Spinner, Modal, toast, EmptyState } from '../components/ui'
import ResultToggle, { CycleLegend, toggleLabel } from '../components/ResultToggle'
import { nextResult, saveResult, undoResult, refreshCaseResultsStatus } from '../results'

const OPEN_STATUSES = ['draft', 'results_entered', 'reviewed']
const MAX_COLUMNS = 6

const pendingOf = (list) => list.filter((r) => !r.result).length

export default function BulkResults() {
  const s = useSession()
  const [cases, setCases] = useState(null)
  const [picked, setPicked] = useState([])
  const [rows, setRows] = useState([])
  const [loadingRows, setLoadingRows] = useState(false)
  const [overrides, setOverrides] = useState({})
  const [selectMode, setSelectMode] = useState(false)
  const [selection, setSelection] = useState(() => new Set())
  const [confirmApply, setConfirmApply] = useState(null)
  const [bulkUndo, setBulkUndo] = useState(null)
  const [busy, setBusy] = useState(false)
  const cellRefs = useRef({})

  async function loadCases() {
    try {
      const list = await db.selectShared('labCases', { status: { in: OPEN_STATUSES } }, { order: '-createdAt', limit: 40 })
      setCases(list)
      setPicked((prev) => (prev.length ? prev.filter((id) => list.some((c) => c.id === id)) : list.slice(0, 4).map((c) => c.id)))
    } catch (e) {
      toast(e?.say || 'تعذّر تحميل القضايا', 'error')
      setCases([])
    }
  }

  useEffect(() => { loadCases() }, [])

  const pickedKey = picked.join(',')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!picked.length) { setRows([]); return }
      setLoadingRows(true)
      try {
        const list = await db.selectAllShared('labResults', { caseId: { in: picked } }).catch(() => [])
        if (alive) {
          setRows(list || [])
          setOverrides({})
          setSelection(new Set())
        }
      } finally {
        if (alive) setLoadingRows(false)
      }
    }
    load()
    return () => { alive = false }
  }, [pickedKey])

  const columns = useMemo(
    () => picked.map((id) => (cases || []).find((c) => c.id === id)).filter(Boolean),
    [picked, cases],
  )

  const cellMap = useMemo(() => {
    const m = new Map()
    for (const r of rows) m.set(`${r.caseId}|${r.substanceCode}`, r)
    return m
  }, [rows])

  const substanceRows = useMemo(() => {
    const m = new Map()
    for (const r of rows) if (!m.has(r.substanceCode)) m.set(r.substanceCode, r)
    return [...m.values()].sort((a, b) => String(a.nameAr || '').localeCompare(String(b.nameAr || ''), 'ar'))
  }, [rows])

  const valueOf = (r) => (Object.prototype.hasOwnProperty.call(overrides, r.id) ? overrides[r.id] : r.result || null)

  const pendingTotal = useMemo(() => rows.filter((r) => !valueOf(r)).length, [rows, overrides])
  const selectedRows = useMemo(() => rows.filter((r) => selection.has(r.id)), [rows, selection])

  function focusCell(ri, ci) {
    const list = substanceRows.map((_, i) => i)
    if (!list.length) return
    const r = Math.max(0, Math.min(substanceRows.length - 1, ri))
    const c = Math.max(0, Math.min(columns.length - 1, ci))
    cellRefs.current[`${r}-${c}`]?.focus()
  }

  function onCellKey(e, ri, ci) {
    const map = {
      ArrowDown: [ri + 1, ci],
      ArrowUp: [ri - 1, ci],
      ArrowLeft: [ri, ci - 1],
      ArrowRight: [ri, ci + 1],
      Home: [ri, 0],
      End: [ri, columns.length - 1],
    }
    const next = map[e.key]
    if (!next) return
    e.preventDefault()
    focusCell(next[0], next[1])
  }

  async function toggleCell(row) {
    if (selectMode) {
      setSelection((prev) => {
        const n = new Set(prev)
        if (n.has(row.id)) n.delete(row.id)
        else n.add(row.id)
        return n
      })
      return
    }
    if (!s.canWrite) return
    const current = valueOf(row)
    const to = nextResult(current)
    setOverrides((o) => ({ ...o, [row.id]: to }))
    const res = await saveResult({ groupId: s.groupId, row: { ...row, result: current }, to, personName: s.personName, source: 'bulk' })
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
      setRows((list) => list.map((r) => (r.id === row.id ? { ...r, result: res.to, resultAt: res.at } : r)))
      if (res.auditFailed) {
        toast('تم حفظ النتيجة، لكن تعذّر تقييد سجل التدقيق', 'error')
      }
      const statusRes = await refreshCaseResultsStatus(s.groupId, row.caseId)
      if (statusRes?.statusUpdateFailed) {
        toast('تم حفظ النتيجة، لكن تعذّر تحديث ملخص حالة القضية', 'error')
      }
    }
  }

  async function applyResult(target) {
    const items = selectedRows
    if (!items.length) return
    setBusy(true)
    const value = target === 'clear' ? null : target
    const changes = []
    let failed = 0
    let auditFailedCount = 0
    for (const r of items) {
      const from = valueOf(r)
      if (from === value) continue
      const res = await saveResult({
        groupId: s.groupId,
        row: { ...r, result: from },
        to: value,
        personName: s.personName,
        source: 'bulk-apply',
      })
      if (res.ok && res.changed) {
        changes.push({ ...r, from: res.from, to: res.to, auditId: res.auditId })
        if (res.auditFailed) auditFailedCount += 1
      } else if (!res.ok) failed += 1
    }
    if (changes.length) {
      setRows((list) => list.map((r) => {
        const hit = changes.find((c) => c.id === r.id)
        return hit ? { ...r, result: hit.to } : r
      }))
      setOverrides({})
      setBulkUndo(changes)
      const ids = [...new Set(changes.map((c) => c.caseId))]
      const statusResults = await Promise.all(ids.map((caseId) => refreshCaseResultsStatus(s.groupId, caseId)))
      if (statusResults.some((sr) => sr?.statusUpdateFailed)) {
        toast('تم حفظ النتائج، لكن تعذّر تحديث ملخص حالة بعض القضايا', 'error')
      }
      toast(`تم تطبيق النتيجة على ${changes.length} خلية`, 'success')
    }
    if (auditFailedCount) toast(`تحذير: تعذّر تقييد سجل التدقيق لـ ${auditFailedCount} نتيجة`, 'error')
    if (failed) toast(`تعذّر حفظ ${failed} خلية — تحقق من الصلاحيات`, 'error')
    setSelection(new Set())
    setSelectMode(false)
    setConfirmApply(null)
    setBusy(false)
  }

  async function undoBulk() {
    if (!bulkUndo?.length) return
    setBusy(true)
    let failed = 0
    let auditFailedCount = 0
    for (const c of bulkUndo) {
      const res = await undoResult({
        groupId: s.groupId,
        change: c,
        personName: s.personName,
        source: 'bulk-undo',
      })
      if (!res.ok) failed += 1
      else if (res.auditFailed) auditFailedCount += 1
    }
    setRows((list) => list.map((r) => {
      const hit = bulkUndo.find((c) => c.id === r.id)
      return hit ? { ...r, result: hit.from || null } : r
    }))
    const ids = [...new Set(bulkUndo.map((c) => c.caseId))]
    await Promise.all(ids.map((caseId) => refreshCaseResultsStatus(s.groupId, caseId)))
    setBulkUndo(null)
    setBusy(false)
    if (auditFailedCount) toast(`تحذير: تعذّر تقييد سجل التراجع لـ ${auditFailedCount} نتيجة`, 'error')
    toast(failed ? `تم التراجع جزئياً (${failed} خلية تعذّر تراجعها)` : 'تم التراجع عن العملية الجماعية', failed ? 'error' : 'success')
  }

  if (cases === null) return <Spinner />
  if (!cases.length) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <EmptyState
          icon={ClipboardCheck}
          title="لا توجد قضايا مفتوحة"
          desc="كل القضايا معتمدة، أو لم تُسجَّل قضايا بعد. أنشئ قضية جديدة أو دفعة تسجيل جماعي للبدء."
          action={<Link to="/new" className="btn-primary">قضية جديدة</Link>}
        />
      </div>
    )
  }

  return (
    <div className="max-w-[1400px] mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="mb-4">
        <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">إدخال النتائج الجماعي</h1>
        <p className="text-[12.5px] text-slate-500 mt-0.5">
          نفس آلية النقرة الواحدة على مستوى عدة قضايا — كل خلية نتيجة مستقلة لقضيتها ولا تُنسخ بين المرضى
        </p>
      </div>

      <div className="card p-3.5 md:p-4 mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="text-[12.5px] font-semibold text-primary">القضايا المعروضة (حتى {MAX_COLUMNS})</div>
          <div className="text-[11.5px] text-slate-400">
            {picked.length} قضية · {pendingTotal} نتيجة لم تُسجَّل بعد
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
          {cases.map((c) => {
            const on = picked.includes(c.id)
            return (
              <button
                key={c.id}
                onClick={() => {
                  setPicked((prev) => {
                    if (prev.includes(c.id)) return prev.filter((x) => x !== c.id)
                    if (prev.length >= MAX_COLUMNS) return prev
                    return [...prev, c.id]
                  })
                }}
                className={`rounded-lg border px-2 py-1.5 text-[11.5px] transition text-start ${
                  on ? 'border-secondary bg-secondary/10 text-secondary' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
                title={c.patientName}
              >
                <span className="tabular-nums" style={{ direction: 'ltr' }}>{c.reportNo}</span>
                <span className="text-slate-400"> · </span>
                <span className="truncate inline-block max-w-[110px] align-bottom">{c.patientName}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 md:px-5 py-3 border-b border-slate-100 flex flex-wrap items-center gap-2 justify-between">
          <CycleLegend />
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-ghost btn-sm"
              disabled={!s.canWrite}
              onClick={() => { setSelectMode((v) => !v); setSelection(new Set()) }}
            >
              <MousePointerClick size={14} /> {selectMode ? 'إلغاء التحديد' : 'تحديد خلايا متعددة'}
            </button>
            <button className="btn-ghost btn-sm" onClick={() => loadCases()}>
              <RefreshCw size={14} /> تحديث القضايا
            </button>
          </div>
        </div>

        {selectMode && (
          <div className="px-4 md:px-5 py-2.5 bg-secondary/[0.06] border-b border-secondary/20 flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] text-primary flex-1">
              وضع التحديد: انقر على خلايا النتائج لتحديدها ({selection.size} محددة) — لا يتغيّر شيء حتى تؤكد التطبيق.
            </span>
            <button
              className="btn-ghost btn-sm"
              disabled={!selection.size}
              onClick={() => setSelection(new Set(rows.map((r) => r.id)))}
            >
              تحديد الكل
            </button>
            <button className="btn-ghost btn-sm" disabled={!selection.size} onClick={() => setSelection(new Set())}>مسح التحديد</button>
            <span className="text-[11.5px] text-slate-500">تطبيق على المحدد:</span>
            <button className="btn-ghost btn-sm text-rose-700" disabled={!selection.size} onClick={() => setConfirmApply('positive')}>إيجابي</button>
            <button className="btn-ghost btn-sm text-emerald-700" disabled={!selection.size} onClick={() => setConfirmApply('negative')}>سلبي</button>
            <button className="btn-ghost btn-sm" disabled={!selection.size} onClick={() => setConfirmApply('clear')}>لم تُسجَّل بعد</button>
          </div>
        )}

        {bulkUndo?.length > 0 && (
          <div className="px-4 md:px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] text-amber-800 flex-1">
              تم تطبيق نتيجة على {bulkUndo.length} خلية — يمكن التراجع عن العملية كاملة، ويُقيَّد التراجع في سجل التدقيق.
            </span>
            <button className="btn-ghost btn-sm" onClick={undoBulk} disabled={busy}>
              <RotateCcw size={14} /> تراجع
            </button>
            <button className="text-slate-400 p-1" onClick={() => setBulkUndo(null)} aria-label="إغلاق">×</button>
          </div>
        )}

        {!columns.length ? (
          <div className="p-6 text-center text-[13px] text-slate-400">اختر قضية واحدة على الأقل لعرض شبكة النتائج.</div>
        ) : loadingRows ? (
          <Spinner />
        ) : !substanceRows.length ? (
          <div className="p-6 text-center text-[13px] text-slate-400">القضايا المختارة لا تحتوي مواد مفحوصة بعد.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className="th sticky right-0 bg-white z-10">المادة</th>
                  {columns.map((c) => {
                    const caseRows = rows.filter((r) => r.caseId === c.id)
                    const pend = pendingOf(caseRows.map((r) => ({ ...r, result: valueOf(r) })))
                    return (
                      <th key={c.id} className="th min-w-[150px]">
                        <Link to={`/case/${c.id}`} className="block hover:underline">
                          <div className="tabular-nums text-primary" style={{ direction: 'ltr' }}>{c.reportNo}</div>
                          <div className="text-[11px] font-normal text-slate-500 truncate max-w-[150px]">{c.patientName}</div>
                          <div className={`text-[10.5px] font-normal ${pend ? 'text-amber-600' : 'text-emerald-600'}`}>
                            {pend ? `${pend} معلّقة` : 'مكتملة'}
                          </div>
                        </Link>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {substanceRows.map((sub, ri) => (
                  <tr key={sub.substanceCode}>
                    <td className="td sticky right-0 bg-white z-10">
                      <div className="text-[12.5px] font-medium text-slate-800">{sub.nameAr}</div>
                      <div className="text-[10.5px] text-slate-400" style={{ direction: 'ltr', textAlign: 'right' }}>{sub.nameEn}</div>
                    </td>
                    {columns.map((c, ci) => {
                      const row = cellMap.get(`${c.id}|${sub.substanceCode}`)
                      if (!row) {
                        return (
                          <td key={c.id} className="td">
                            <div className="rounded-lg border border-dashed border-slate-200 text-center text-slate-300 text-[12px] py-2">—</div>
                          </td>
                        )
                      }
                      return (
                        <td key={c.id} className="td">
                          <ResultToggle
                            compact
                            value={valueOf(row)}
                            onToggle={() => {
                              // يُبقي الخلية تحت التركيز حتى يعمل مفتاح المسافة والأسهم بعد النقر بالماوس
                              cellRefs.current[`${ri}-${ci}`]?.focus()
                              toggleCell(row)
                            }}
                            disabled={!selectMode && !s.canWrite}
                            selected={selection.has(row.id)}
                            title={`${c.patientName} — ${row.nameAr}`}
                            idx={`${ri}-${ci}`}
                            cellRef={(el) => { cellRefs.current[`${ri}-${ci}`] = el }}
                            onKeyDown={(e) => onCellKey(e, ri, ci)}
                          />
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 md:px-5 py-3 border-t border-slate-100 flex items-start gap-2 text-[11.5px] text-slate-500">
          <AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-500" />
          <span>
            التطبيق الجماعي يتطلب اختيارك الصريح للنتيجة وتأكيدها، ولا ينسخ نتائج مريض إلى آخر تلقائياً. كل تطبيق وكل تراجع
            يُسجَّل في سجل تدقيق النتائج بالمستخدم والوقت.
          </span>
        </div>
      </div>

      <Modal
        open={!!confirmApply}
        onClose={() => setConfirmApply(null)}
        title="تطبيق نتيجة على الخلايا المحددة"
        size="sm"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setConfirmApply(null)}>إلغاء</button>
            <button className="btn-primary" onClick={() => applyResult(confirmApply)} disabled={busy}>
              {busy ? 'جارٍ التطبيق…' : 'تأكيد التطبيق'}
            </button>
          </>
        }
      >
        <p className="text-[13px] text-slate-600 leading-relaxed">
          ستُطبَّق النتيجة <strong>{confirmApply === 'clear' ? 'لم تُسجَّل بعد' : toggleLabel(confirmApply)}</strong> على{' '}
          <strong>{selection.size}</strong> خلية مختارة لمواد وقضايا مختلفة. لن تتأثر أي خلية غير محددة.
        </p>
        <p className="text-[12px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5 mt-3 leading-relaxed">
          راجع التحديد جيداً: هذا إجراء جماعي على نتائج مخبرية، وسيُسجَّل باسمك مع إمكانية التراجع.
        </p>
      </Modal>
    </div>
  )
}
