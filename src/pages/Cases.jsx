import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Filter, FolderSearch, FileText, ArrowLeft, X } from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useSession } from '../hooks/useSession'
import { CASE_STATUS } from '../constants'
import { StatusPill, EmptyState, Spinner, toast } from '../components/ui'
import { paymentSummaryByCase } from '../finance'
import { PaymentBadge } from '../components/PaymentPanel'
import { loadConfig, maskNationalId } from '../data'

export default function Cases() {
  const s = useSession()
  const nav = useNavigate()
  const { data: rows, loading } = useLiveShared('labCases', { order: '-createdAt', limit: 400 })
  const { data: payments } = useLiveShared('payments', { order: '-createdAt', limit: 800 })
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [authority, setAuthority] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [hits, setHits] = useState(null)
  const [cfg, setCfg] = useState(null)
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    loadConfig()
      .then(setCfg)
      .catch((err) => {
        console.error('[Cases] loadConfig failed:', err)
        toast(err?.say || 'تعذّر تحميل إعدادات المعمل', 'error')
      })
  }, [])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) { setHits(null); return }
    let alive = true
    setSearching(true)
    const t = setTimeout(async () => {
      try {
        const res = await db.searchShared('labCases', term, { fields: ['patientName', 'caseNo', 'reportNo', 'nationalId', 'internalId'] })
        if (alive) setHits(res)
      } catch {
        if (alive) setHits([])
      } finally {
        if (alive) setSearching(false)
      }
    }, 350)
    return () => { alive = false; clearTimeout(t) }
  }, [q])

  const list = useMemo(() => {
    let base = hits ?? rows
    if (status) base = base.filter((r) => r.status === status)
    if (authority) base = base.filter((r) => r.authority === authority)
    if (from) base = base.filter((r) => (r.regDate || '') >= from)
    if (to) base = base.filter((r) => (r.regDate || '') <= to)
    return [...base].sort((a, b) => String(b.reportNo || '').localeCompare(String(a.reportNo || '')))
  }, [rows, hits, status, authority, from, to])

  const authorities = cfg?.options?.authorities || ['مدني', 'نيابة', 'طوارئ']
  const payMap = useMemo(() => paymentSummaryByCase(payments || []), [payments])
  const reveal = s.canApprove && cfg?.lab?.showFullId
  const activeFilters = [status, authority, from, to].filter(Boolean).length

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">أرشيف القضايا</h1>
          <p className="text-[12.5px] text-slate-500 mt-0.5">بحث وتصفية في كل القضايا المسجلة بالمختبر</p>
        </div>
        <div className="text-[12.5px] text-slate-500">{list.length} قضية معروضة</div>
      </div>

      <div className="card p-3.5 md:p-4 mb-4">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="inp pr-10"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="بحث بالاسم، رقم القضية، رقم التقرير، الرقم القومي…"
            />
            {q && (
              <button onClick={() => setQ('')} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <X size={16} />
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 md:flex gap-2">
            <select className="inp md:w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">كل الحالات</option>
              {Object.entries(CASE_STATUS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <select className="inp md:w-36" value={authority} onChange={(e) => setAuthority(e.target.value)}>
              <option value="">كل الجهات</option>
              {authorities.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <input type="date" className="inp md:w-40" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="من تاريخ" />
            <input type="date" className="inp md:w-40" value={to} onChange={(e) => setTo(e.target.value)} aria-label="إلى تاريخ" />
          </div>
        </div>
        {activeFilters > 0 && (
          <button
            className="text-[12px] text-secondary font-medium mt-2 flex items-center gap-1"
            onClick={() => { setStatus(''); setAuthority(''); setFrom(''); setTo('') }}
          >
            <X size={13} /> مسح {activeFilters} مُرشِّح
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        {loading || searching ? (
          <Spinner />
        ) : !list.length ? (
          <EmptyState
            icon={FolderSearch}
            title="لا توجد نتائج مطابقة"
            desc={q ? 'جرّب كلمة بحث أخرى أو أعد ضبط المُرشِّحات.' : 'لم تُسجَّل قضايا بعد.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr>
                  <th className="th">رقم التقرير</th>
                  <th className="th">المفحوص</th>
                  <th className="th">الرقم القومي</th>
                  <th className="th">الجهة</th>
                  <th className="th">رقم القضية</th>
                  <th className="th">العينات</th>
                  <th className="th">التاريخ</th>
                  <th className="th">الحالة</th>
                  <th className="th">السداد</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 cursor-pointer" onClick={() => nav(`/case/${c.id}`)}>
                    <td className="td font-medium text-primary tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>{c.reportNo}</td>
                    <td className="td">{c.patientName}</td>
                    <td className="td text-slate-500 tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>{maskNationalId(c.nationalId, reveal)}</td>
                    <td className="td text-slate-500">{c.authority || '—'}</td>
                    <td className="td text-slate-500">{c.caseNo || '—'}</td>
                    <td className="td text-slate-500 text-[12.5px]">{(c.samples || []).join('، ') || '—'}</td>
                    <td className="td text-slate-500 tabular-nums">{c.regDate || '—'}</td>
                    <td className="td"><StatusPill status={c.status} /></td>
                    <td className="td"><PaymentBadge summary={payMap.get(c.id)} /></td>
                    <td className="td">
                      <Link
                        to={`/report/${c.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[12.5px] text-secondary font-medium hover:underline"
                      >
                        <FileText size={14} /> التقرير
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="text-[11.5px] text-slate-400 mt-3">
        تنبيه: تُعرض الرقم القومي مقنّعاً افتراضياً، ولا يظهر كاملاً إلا لمن لديه صلاحية المراجعة ومع تشغيل الخيار من الإعدادات.
      </p>
    </div>
  )
}
