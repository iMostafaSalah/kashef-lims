import React, { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowRight, Layers, Search, FileText, ClipboardList, FlaskConical, CheckCircle2,
  Clock3, Beaker, AlertTriangle, Table2, X,
} from 'lucide-react'
import { useLiveShared } from '../lib/useLive'
import { db } from '../lib/db'
import { Spinner, Stat } from '../components/ui'
import { CASE_STATUS } from '../constants'
import { CATEGORY_LABEL, CATEGORY_TONE, caseStage } from '../intake'
import { maskNationalId } from '../data'
import { useSession } from '../hooks/useSession'

const FILTERS = [
  { key: '', label: 'الكل' },
  { key: 'waiting', label: 'بانتظار التحليل' },
  { key: 'entered', label: 'نتائج مُدخلة' },
  { key: 'reviewed', label: 'تمت المراجعة' },
  { key: 'final', label: 'نهائي معتمد' },
]

export default function IntakeMonitor() {
  const { id } = useParams()
  const s = useSession()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('')
  const [row, setRow] = useState(null)
  const [loadingBatch, setLoadingBatch] = useState(true)
  const { data: cases, loading } = useLiveShared('labCases', { filters: { batchId: id }, order: '-createdAt' })

  useEffect(() => {
    let alive = true
    db.getShared('intakeBatches', id)
      .then((b) => { if (alive) setRow(b) })
      .catch(() => { if (alive) setRow(null) })
      .finally(() => { if (alive) setLoadingBatch(false) })
    return () => { alive = false }
  }, [id])

  const counts = useMemo(() => {
    const list = cases || []
    const out = { total: list.length, waiting: 0, entered: 0, reviewed: 0, final: 0 }
    for (const c of list) out[caseStage(c).key] += 1
    return out
  }, [cases])

  const leftover = row?.rows?.length || 0

  const list = useMemo(() => {
    let base = cases || []
    const term = q.trim().toLowerCase()
    if (term) {
      base = base.filter((c) => `${c.patientName} ${c.reportNo} ${c.caseNo} ${c.nationalId} ${c.internalId}`.toLowerCase().includes(term))
    }
    if (filter) base = base.filter((c) => caseStage(c).key === filter)
    return base
  }, [cases, q, filter])

  if (loadingBatch && !row) return <Spinner />
  if (!row) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 text-center">
        <p className="font-display font-semibold text-slate-700">الدفعة غير موجودة أو لا تملك صلاحية عرضها</p>
        <Link to="/intake" className="btn-ghost mt-4">رجوع إلى التسجيل الجماعي</Link>
      </div>
    )
  }

  const pct = (n) => (counts.total ? Math.round((n / counts.total) * 100) : 0)

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div className="flex items-start gap-3 min-w-0">
          <Link to="/intake" className="btn-ghost btn-sm shrink-0"><ArrowRight size={15} /></Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display font-semibold text-[19px] md:text-[23px] text-primary leading-tight" style={{ direction: 'ltr' }}>
                {row.batchNo}
              </h1>
              <span className={`chip border ${CATEGORY_TONE[row.category]}`}>{CATEGORY_LABEL[row.category]}</span>
            </div>
            <p className="text-[12.5px] text-slate-500 mt-0.5">
              متابعة الدفعة · {row.label || 'بدون وصف'} · {row.regDate || '—'}
            </p>
          </div>
        </div>
        <Link to={`/intake/${row.id}`} className="btn-ghost btn-sm">
          <Table2 size={14} /> فتح المحرر
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-4">
        <Stat label="إجمالي القضايا" value={counts.total} icon={Layers} tone="teal" sub={`${leftover} صف لم يُحفظ بعد`} />
        <Stat label="بانتظار التحليل" value={counts.waiting} icon={Clock3} />
        <Stat label="نتائج مُدخلة" value={counts.entered} icon={FlaskConical} />
        <Stat label="نهائي معتمد" value={counts.final} icon={CheckCircle2} sub={`${counts.reviewed} تمت مراجعتها`} />
      </div>

      {/* أشرطة التقدّم */}
      <div className="card p-4 mb-4">
        <div className="flex items-center gap-2 mb-3">
          <ClipboardList size={16} className="text-secondary" />
          <h2 className="font-display font-semibold text-[14.5px] text-primary">تقدّم الدفعة</h2>
          <span className="text-[12px] text-slate-400 ms-auto">
            {counts.total + leftover} سجل إجمالي
          </span>
        </div>
        <div className="space-y-2.5">
          {[
            { label: 'قضايا مسجّلة في قاعدة البيانات', n: counts.total, tone: 'bg-secondary' },
            { label: 'نتائج مُدخلة / تمت مراجعتها', n: counts.entered + counts.reviewed + counts.final, tone: 'bg-sky-500' },
            { label: 'تقارير نهائية معتمدة', n: counts.final, tone: 'bg-emerald-500' },
            { label: 'صفوف بحاجة لاستكمال', n: leftover, tone: 'bg-amber-500' },
          ].map((b) => (
            <div key={b.label}>
              <div className="flex items-center justify-between text-[12px] text-slate-600 mb-1">
                <span>{b.label}</span>
                <span className="tabular-nums">{b.n} · {pct(b.n)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full ${b.tone} transition-all`} style={{ width: `${Math.min(100, pct(b.n))}%` }} />
              </div>
            </div>
          ))}
        </div>
        {leftover > 0 && (
          <div className="mt-3 flex items-start gap-2 text-[12px] text-amber-800 bg-amber-50 border border-amber-100 rounded-xl p-2.5">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <span>{leftover} صفاً في المحرر لم يُحوَّل بعد إلى قضايا (بيانات ناقصة أو تكرار غير مؤكَّد). افتح المحرر لاستكمالها.</span>
          </div>
        )}
      </div>

      {/* إعدادات الدفعة */}
      <div className="card p-4 mb-4">
        <div className="flex items-center gap-2 mb-2.5">
          <Beaker size={16} className="text-secondary" />
          <h2 className="font-display font-semibold text-[14.5px] text-primary">إعدادات الدفعة المشتركة</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[12.5px]">
          <div><span className="text-slate-400 block text-[11.5px]">تاريخ التسجيل</span>{row.regDate || '—'}</div>
          <div><span className="text-slate-400 block text-[11.5px]">نوع العينة</span>{row.sampleType || '—'}</div>
          <div><span className="text-slate-400 block text-[11.5px]">الجهة المحيلة</span>{row.authority || '—'}</div>
          <div><span className="text-slate-400 block text-[11.5px]">طرق الفحص</span>{(row.testCodes || []).map((c) => c.toUpperCase()).join('، ') || '—'}</div>
        </div>
        <div className="mt-2 text-[12.5px] text-slate-500">
          لوحة المواد: {(row.substanceCodes || []).length} مادة — كل قضية تبدأ بصفوف نتائج فارغة لا تُملأ تلقائياً.
        </div>
      </div>

      {/* القضايا */}
      <div className="card overflow-hidden">
        <div className="p-3 md:p-4 border-b border-slate-100 flex flex-col md:flex-row gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="inp pr-9 py-2" value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم، رقم التقرير، رقم القضية…" />
            {q && (
              <button onClick={() => setQ('')} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"><X size={15} /></button>
            )}
          </div>
          <div className="flex gap-1.5 overflow-x-auto">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-lg border px-2.5 py-1.5 text-[12px] whitespace-nowrap transition ${
                  filter === f.key ? 'border-secondary bg-secondary/10 text-secondary font-medium' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <Spinner />
        ) : !list.length ? (
          <div className="py-12 text-center text-[13px] text-slate-500">
            {counts.total ? 'لا توجد قضايا مطابقة للمُرشِّح' : 'لم تُحفظ قضايا من هذه الدفعة بعد'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px]">
              <thead>
                <tr>
                  <th className="th">رقم التقرير</th>
                  <th className="th">المفحوص</th>
                  <th className="th">الرقم القومي</th>
                  <th className="th">رقم القضية</th>
                  <th className="th">الجهة</th>
                  <th className="th">التاريخ</th>
                  <th className="th">المرحلة</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => {
                  const stage = caseStage(c)
                  const status = CASE_STATUS[c.status] || CASE_STATUS.draft
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="td font-medium text-primary tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>{c.reportNo}</td>
                      <td className="td"><Link to={`/case/${c.id}`} className="hover:text-secondary hover:underline">{c.patientName}</Link></td>
                      <td className="td text-slate-500 tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>
                        {maskNationalId(c.nationalId, s.canApprove)}
                      </td>
                      <td className="td text-slate-500">{c.caseNo || '—'}</td>
                      <td className="td text-slate-500">{c.authority || '—'}</td>
                      <td className="td text-slate-500 tabular-nums">{c.regDate || '—'}</td>
                      <td className="td"><span className={`chip ${status.tone}`}>{stage.label}</span></td>
                      <td className="td">
                        <div className="flex items-center gap-2.5">
                          <Link to={`/case/${c.id}`} className="text-[12.5px] text-secondary font-medium hover:underline">فتح</Link>
                          <Link to={`/report/${c.id}`} className="text-[12.5px] text-slate-500 hover:underline flex items-center gap-1">
                            <FileText size={13} /> التقرير
                          </Link>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="text-[11.5px] text-slate-400 mt-3">
        كل قضية في هذه الدفعة مستقلة تماماً: نتائجها وتعليقاتها واعتمادها لا تتأثر بأي قضية أخرى.
      </p>
    </div>
  )
}
